-- Production Broadcast Dispatch Engine & Atomic Claim Transaction
BEGIN;

-- 1. Atomic claim transaction RPC
CREATE OR REPLACE FUNCTION public.claim_technician_offer(
  p_offer_id uuid,
  p_technician_id uuid
) RETURNS json AS $$
DECLARE
  v_repair_id uuid;
  v_offer_status text;
  v_assignment_status text;
BEGIN
  -- Lock the offer row
  SELECT repair_request_id, status INTO v_repair_id, v_offer_status
  FROM public.technician_offers
  WHERE id = p_offer_id
  FOR UPDATE;

  IF v_offer_status IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Offer record not found.');
  END IF;

  IF v_offer_status != 'Pending' THEN
    RETURN json_build_object('success', false, 'message', 'Offer is no longer pending or has already been claimed.');
  END IF;

  -- Lock repair request row
  SELECT assignment_status INTO v_assignment_status
  FROM public.repair_requests
  WHERE id = v_repair_id
  FOR UPDATE;

  IF v_assignment_status != 'Searching' AND v_assignment_status != 'Pending' THEN
    RETURN json_build_object('success', false, 'message', 'Repair has already been accepted by another technician.');
  END IF;

  -- Update repair request atomically
  UPDATE public.repair_requests
  SET technician_id = p_technician_id,
      assignment_status = 'Accepted',
      repair_status = 'Accepted',
      accepted_at = timezone('utc'::text, now()),
      service_flow = 'PendingSelection',
      updated_at = timezone('utc'::text, now())
  WHERE id = v_repair_id;

  -- Accept winning offer
  UPDATE public.technician_offers
  SET status = 'Accepted',
      updated_at = timezone('utc'::text, now())
  WHERE id = p_offer_id;

  -- Cancel all other pending offers for this repair request
  UPDATE public.technician_offers
  SET status = 'Cancelled',
      updated_at = timezone('utc'::text, now())
  WHERE repair_request_id = v_repair_id
    AND id != p_offer_id
    AND status = 'Pending';

  -- Add status history log
  INSERT INTO public.repair_status_history (repair_request_id, status, remarks, changed_by)
  VALUES (
    v_repair_id,
    'Accepted',
    'Repair offer accepted by technician. Assignment confirmed atomically.',
    p_technician_id
  );

  RETURN json_build_object('success', true, 'repair_id', v_repair_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Broadcast dispatch engine function (dispatches up to 30 nearest technicians)
CREATE OR REPLACE FUNCTION public.process_dispatch_queue()
RETURNS void AS $$
DECLARE
  q_row record;
  cust_lat double precision;
  cust_lng double precision;
  tech_record record;
  current_rad integer;
  rank_counter integer;
  title_text text;
  msg_text text;
  radius_steps integer[] := ARRAY[10, 20, 30, 50, 100];
BEGIN
  -- Process active dispatch queue rows
  FOR q_row IN 
    SELECT dq.*, rr.brand, rr.model, rr.pickup_address_id, rr.customer_id, rr.search_radius
    FROM public.dispatch_queue dq
    JOIN public.repair_requests rr ON dq.repair_request_id = rr.id
    WHERE dq.processed = false 
      AND rr.technician_id IS NULL
      AND rr.repair_status = 'Submitted'
      AND rr.assignment_status = 'Searching'
  LOOP
    -- Fetch customer address coordinates
    SELECT coalesce(latitude, 28.6139), coalesce(longitude, 77.2090)
    INTO cust_lat, cust_lng
    FROM public.customer_addresses
    WHERE id = q_row.pickup_address_id;

    IF cust_lat IS NULL THEN
      cust_lat := 28.6139;
      cust_lng := 77.2090;
    END IF;

    current_rad := coalesce(q_row.search_radius, 10);
    rank_counter := 0;

    -- Query up to 30 nearest available technicians within radius
    FOR tech_record IN
      SELECT 
        tp.id as tech_profile_id,
        tp.profile_id,
        tp.shop_name,
        public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) as distance
      FROM public.technician_profiles tp
      JOIN public.profiles p ON tp.profile_id = p.id
      WHERE p.account_status = 'Active'
        AND p.is_verified = true
        AND tp.availability_status = 'Available'
        AND tp.latitude IS NOT NULL
        AND tp.longitude IS NOT NULL
        AND public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) <= current_rad
        AND (
          tp.supported_brands IS NULL OR
          coalesce(cardinality(tp.supported_brands), 0) = 0 OR
          EXISTS (
            SELECT 1 
            FROM unnest(tp.supported_brands) b 
            WHERE lower(b) = lower(q_row.brand)
          )
        )
        AND NOT EXISTS (
          SELECT 1 
          FROM public.technician_offers 
          WHERE repair_request_id = q_row.repair_request_id 
            AND technician_id = tp.id
        )
      ORDER BY distance ASC
      LIMIT 30
    LOOP
      rank_counter := rank_counter + 1;

      -- Insert pending offer with persistent 24-hour expiration (repair stays visible until accepted)
      INSERT INTO public.technician_offers (repair_request_id, technician_id, status, expires_at)
      VALUES (
        q_row.repair_request_id,
        tech_record.tech_profile_id,
        'Pending',
        timezone('utc'::text, now()) + interval '24 hours'
      )
      ON CONFLICT DO NOTHING;

      -- Send priority notification
      IF rank_counter = 1 THEN
        title_text := '🔥 Highest Priority Repair Offer';
        msg_text := '[Highest Priority] Job Offer: ' || q_row.brand || ' ' || q_row.model || 
                    '. Distance: ' || round(tech_record.distance::numeric, 1) || 
                    ' KM. [Repair ID: ' || substring(q_row.repair_request_id::text from 1 for 8) || ']';
      ELSE
        title_text := 'New Repair Offer Available';
        msg_text := '[Normal Priority] Job Offer: ' || q_row.brand || ' ' || q_row.model || 
                    '. Distance: ' || round(tech_record.distance::numeric, 1) || 
                    ' KM. [Repair ID: ' || substring(q_row.repair_request_id::text from 1 for 8) || ']';
      END IF;

      INSERT INTO public.notifications (user_id, title, message, notification_type, is_read)
      VALUES (tech_record.profile_id, title_text, msg_text, 'System', false);
    LOOP_END:
    END LOOP;

    -- Mark queue entry processed
    UPDATE public.dispatch_queue
    SET processed = true, updated_at = timezone('utc'::text, now())
    WHERE id = q_row.id;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Automatic Radius Escalation Engine (Runs periodically for unassigned repairs > 60s)
CREATE OR REPLACE FUNCTION public.expand_search_radii()
RETURNS void AS $$
DECLARE
  r_rec record;
  next_radius integer;
BEGIN
  FOR r_rec IN
    SELECT id, search_radius, created_at
    FROM public.repair_requests
    WHERE assignment_status = 'Searching'
      AND technician_id IS NULL
      AND created_at <= timezone('utc'::text, now()) - interval '60 seconds'
  LOOP
    next_radius := CASE coalesce(r_rec.search_radius, 10)
      WHEN 10 THEN 20
      WHEN 20 THEN 30
      WHEN 30 THEN 50
      WHEN 50 THEN 100
      ELSE 100
    END;

    IF next_radius > coalesce(r_rec.search_radius, 10) THEN
      UPDATE public.repair_requests
      SET search_radius = next_radius, updated_at = timezone('utc'::text, now())
      WHERE id = r_rec.id;

      INSERT INTO public.dispatch_queue (repair_request_id, round, escalate_at, processed)
      VALUES (r_rec.id, next_radius, timezone('utc'::text, now()), false)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- Re-trigger dispatch processing
  PERFORM public.process_dispatch_queue();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMIT;
