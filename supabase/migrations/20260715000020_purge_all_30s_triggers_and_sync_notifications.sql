-- Migration 20: Purge all 30s legacy notifications/triggers and synchronize notification text & timeouts to 60 seconds everywhere
BEGIN;

-- 1. Drop legacy triggers if any exist
DROP TRIGGER IF EXISTS trigger_handle_new_repair_dispatch ON public.repair_requests;
DROP FUNCTION IF EXISTS public.handle_new_repair_dispatch();

-- 2. Create updated handle_new_repair_dispatch function with 60s escalation
CREATE OR REPLACE FUNCTION public.handle_new_repair_dispatch()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.dispatch_queue (repair_request_id, round, escalate_at, processed)
  VALUES (new.id, 1, timezone('utc'::text, now()), false)
  ON CONFLICT (repair_request_id, round) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_handle_new_repair_dispatch
  AFTER INSERT ON public.repair_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_repair_dispatch();

-- 3. Replace process_dispatch_queue to strictly enforce 60s timeout and clear notification text
CREATE OR REPLACE FUNCTION public.process_dispatch_queue()
RETURNS void AS $$
DECLARE
  q_row record;
  cust_lat double precision;
  cust_lng double precision;
  tech_record record;
  offer_created boolean;
  title_text text;
  msg_text text;
  current_rad integer;
  radius_steps integer[] := ARRAY[10, 20, 30, 40, 50, 75, 100];
BEGIN
  -- 1. Expire timed-out offers (older than 60s)
  UPDATE public.technician_offers
  SET status = 'Expired', updated_at = timezone('utc'::text, now())
  WHERE status = 'Pending'
    AND expires_at <= timezone('utc'::text, now());

  UPDATE public.delivery_offers
  SET status = 'Expired', updated_at = timezone('utc'::text, now())
  WHERE status = 'Pending'
    AND expires_at <= timezone('utc'::text, now());

  -- 2. Process active dispatch queue rows
  FOR q_row IN 
    SELECT dq.*, rr.brand, rr.model, rr.pickup_address_id, rr.customer_id, rr.search_radius
    FROM public.dispatch_queue dq
    JOIN public.repair_requests rr ON dq.repair_request_id = rr.id
    WHERE dq.processed = false 
      AND rr.technician_id IS NULL
      AND rr.repair_status = 'Submitted'
      AND rr.assignment_status = 'Searching'
  LOOP
    -- Skip if a Pending offer already exists
    IF EXISTS (
      SELECT 1 
      FROM public.technician_offers 
      WHERE repair_request_id = q_row.repair_request_id 
        AND status = 'Pending'
    ) THEN
      CONTINUE;
    END IF;

    -- Fetch customer address coordinates
    SELECT coalesce(latitude, 28.6139), coalesce(longitude, 77.2090)
    INTO cust_lat, cust_lng
    FROM public.customer_addresses
    WHERE id = q_row.pickup_address_id;

    IF cust_lat IS NULL THEN
      cust_lat := 28.6139;
      cust_lng := 77.2090;
    END IF;

    offer_created := false;
    current_rad := q_row.search_radius;

    FOR r_idx IN 1..cardinality(radius_steps) LOOP
      IF radius_steps[r_idx] >= current_rad THEN
        current_rad := radius_steps[r_idx];

        SELECT 
          tp.id as tech_profile_id,
          tp.profile_id,
          tp.shop_name,
          public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) as distance,
          (public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) * 0.4) +
          ((5.0 - coalesce(tp.average_rating, 5.0)) * 2.0) +
          (coalesce(tp.completed_repairs, 0) * 1.5) -
          (coalesce(tp.experience_years, 0) * 0.2) as score
        INTO tech_record
        FROM public.technician_profiles tp
        JOIN public.profiles p ON tp.profile_id = p.id
        WHERE p.account_status = 'Active'
          AND p.is_verified = true
          AND tp.availability_status = 'Available'
          AND tp.latitude IS NOT NULL
          AND tp.longitude IS NOT NULL
          AND public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) <= coalesce(tp.service_radius, 10.0)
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
        ORDER BY score ASC
        LIMIT 1;

        IF tech_record.tech_profile_id IS NOT NULL THEN
          -- Offer found! Insert offer with 60 seconds timeout
          INSERT INTO public.technician_offers (repair_request_id, technician_id, status, expires_at)
          VALUES (
            q_row.repair_request_id,
            tech_record.tech_profile_id,
            'Pending',
            timezone('utc'::text, now()) + interval '60 seconds'
          );

          UPDATE public.repair_requests
          SET search_radius = current_rad, updated_at = timezone('utc'::text, now())
          WHERE id = q_row.repair_request_id;

          INSERT INTO public.repair_status_history (repair_request_id, status, remarks, changed_by)
          VALUES (
            q_row.repair_request_id,
            'Submitted',
            'Repair offer dispatched to technician ' || coalesce(tech_record.shop_name, 'Freelancer') || 
            ' within ' || current_rad || ' KM. Waiting for acceptance (60s countdown).',
            tech_record.profile_id
          );

          title_text := 'New Repair Offer Available';
          msg_text := 'Job Offer: ' || q_row.brand || ' ' || q_row.model || 
                      '. Distance: ' || round(tech_record.distance::numeric, 1) || 
                      ' KM. Response required in 60s. [Repair ID: ' || substring(q_row.repair_request_id::text from 1 for 8) || ']';
          
          INSERT INTO public.notifications (user_id, title, message, notification_type, is_read)
          VALUES (tech_record.profile_id, title_text, msg_text, 'System', false);

          offer_created := true;
          EXIT;
        END IF;
      END IF;
    END LOOP;

    UPDATE public.dispatch_queue
    SET processed = true, updated_at = timezone('utc'::text, now())
    WHERE id = q_row.id;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMIT;
