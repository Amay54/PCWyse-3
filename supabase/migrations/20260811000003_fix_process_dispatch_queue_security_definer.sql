-- Migration 20260811000003: Fix process_dispatch_queue SECURITY DEFINER & Radius Expansion Loop

BEGIN;

CREATE OR REPLACE FUNCTION public.process_dispatch_queue()
RETURNS void AS $$
DECLARE
  q_row record;
  cust_lat double precision;
  cust_lng double precision;
  tech_record record;
  current_rad integer;
  priority_label text;
  title_text text;
  msg_text text;
  matched_count integer;
BEGIN
  -- Process active dispatch queue rows
  FOR q_row IN 
    SELECT dq.id as queue_id, dq.repair_request_id, rr.brand, rr.model, rr.pickup_address_id, rr.customer_id, rr.search_radius, rr.priority_type
    FROM public.dispatch_queue dq
    JOIN public.repair_requests rr ON dq.repair_request_id = rr.id
    WHERE dq.processed = false 
      AND rr.technician_id IS NULL
      AND rr.repair_status = 'Submitted'
      AND rr.assignment_status = 'Searching'
  LOOP
    -- Fetch customer address coordinates with SECURITY DEFINER privileges
    cust_lat := NULL;
    cust_lng := NULL;

    IF q_row.pickup_address_id IS NOT NULL THEN
      SELECT latitude, longitude
      INTO cust_lat, cust_lng
      FROM public.customer_addresses
      WHERE id = q_row.pickup_address_id;
    END IF;

    -- Fallback to default coordinates only if address coordinates missing
    IF cust_lat IS NULL OR cust_lng IS NULL THEN
      cust_lat := 28.6139;
      cust_lng := 77.2090;
    END IF;

    current_rad := coalesce(q_row.search_radius, 10);
    priority_label := coalesce(initcap(q_row.priority_type), 'Normal');
    matched_count := 0;

    -- Query up to 30 nearest available technicians within search radius
    FOR tech_record IN
      SELECT 
        tp.id as tech_profile_id,
        tp.profile_id,
        tp.shop_name,
        public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) as distance
      FROM public.technician_profiles tp
      JOIN public.profiles p ON (tp.profile_id = p.id)
      WHERE (p.account_status = 'Active' OR p.account_status IS NULL)
        AND (p.is_verified = true OR p.is_verified IS NULL)
        AND (tp.availability_status = 'Available' OR tp.availability_status IS NULL)
        AND tp.latitude IS NOT NULL
        AND tp.longitude IS NOT NULL
        AND (
          current_rad >= 50 OR
          public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) <= current_rad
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
      matched_count := matched_count + 1;

      -- Insert pending offer with persistent 24-hour expiration
      INSERT INTO public.technician_offers (repair_request_id, technician_id, status, expires_at)
      VALUES (
        q_row.repair_request_id,
        tech_record.tech_profile_id,
        'Pending',
        timezone('utc'::text, now()) + interval '24 hours'
      )
      ON CONFLICT DO NOTHING;

      -- Send priority notification based on customer priority_type
      title_text := priority_label || ' Repair Offer';
      msg_text := '[' || priority_label || ' Priority] Job Offer: ' || coalesce(q_row.brand, 'Laptop') || ' ' || coalesce(q_row.model, '') || 
                  '. Distance: ' || round(tech_record.distance::numeric, 1) || 
                  ' KM. [Repair ID: ' || substring(q_row.repair_request_id::text from 1 for 8) || ']';

      INSERT INTO public.notifications (user_id, title, message, notification_type, is_read)
      VALUES (tech_record.profile_id, title_text, msg_text, 'System', false);
    END LOOP;

    -- Mark dispatch queue row as processed
    UPDATE public.dispatch_queue
    SET processed = true
    WHERE id = q_row.queue_id;

    -- If no technicians matched at current radius, update search radius or fallback gracefully
    IF matched_count = 0 THEN
      IF current_rad < 100 THEN
        UPDATE public.repair_requests
        SET search_radius = LEAST(current_rad + 20, 100),
            updated_at = timezone('utc'::text, now())
        WHERE id = q_row.repair_request_id;
      ELSE
        UPDATE public.repair_requests
        SET assignment_status = 'WaitingForManualAssignment',
            updated_at = timezone('utc'::text, now())
        WHERE id = q_row.repair_request_id;
      END IF;
    END IF;
  LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.process_dispatch_queue() TO anon, authenticated, service_role;

COMMIT;
