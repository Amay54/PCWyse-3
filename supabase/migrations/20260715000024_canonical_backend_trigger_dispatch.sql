-- Migration 24: Canonical Pure-Backend PostgreSQL Trigger Dispatch Engine (SECURITY DEFINER)
-- Eliminates client-side dispatch and operates entirely within PostgreSQL database triggers.

BEGIN;

-- 1. Ensure calculate_distance function exists
CREATE OR REPLACE FUNCTION public.calculate_distance(
  lat1 double precision,
  lon1 double precision,
  lat2 double precision,
  lon2 double precision
) RETURNS double precision AS $$
DECLARE
  r double precision := 6371.0; -- Earth radius in km
  dlat double precision;
  dlon double precision;
  a double precision;
  c double precision;
BEGIN
  IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN
    RETURN 999999.0;
  END IF;
  dlat := radians(lat2 - lat1);
  dlon := radians(lon2 - lon1);
  a := (sin(dlat / 2.0) ^ 2) + cos(radians(lat1)) * cos(radians(lat2)) * (sin(dlon / 2.0) ^ 2);
  c := 2.0 * atan2(sqrt(a), sqrt(1.0 - a));
  RETURN r * c;
END;
$$ LANGUAGE plpgsql IMMUTABLE SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.calculate_distance(double precision, double precision, double precision, double precision) TO anon, authenticated, service_role;

-- 2. Create process_dispatch_queue function (SECURITY DEFINER)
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
BEGIN
  -- Process active dispatch queue rows
  FOR q_row IN 
    SELECT dq.id as queue_id, dq.repair_request_id, rr.brand, rr.model, rr.pickup_address_id, rr.customer_id, rr.search_radius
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

      -- Insert pending offer with persistent 24-hour expiration
      INSERT INTO public.technician_offers (repair_request_id, technician_id, status, expires_at)
      VALUES (
        q_row.repair_request_id,
        tech_record.tech_profile_id,
        'Pending',
        timezone('utc'::text, now()) + interval '24 hours'
      )
      ON CONFLICT DO NOTHING;

      -- Send priority notification to technician user profile
      IF rank_counter = 1 THEN
        title_text := '🔥 Highest Priority Repair Offer';
        msg_text := '[Highest Priority] Job Offer: ' || coalesce(q_row.brand, 'Laptop') || ' ' || coalesce(q_row.model, '') || 
                    '. Distance: ' || round(tech_record.distance::numeric, 1) || 
                    ' KM. [Repair ID: ' || substring(q_row.repair_request_id::text from 1 for 8) || ']';
      ELSE
        title_text := 'New Repair Offer Available';
        msg_text := '[Normal Priority] Job Offer: ' || coalesce(q_row.brand, 'Laptop') || ' ' || coalesce(q_row.model, '') || 
                    '. Distance: ' || round(tech_record.distance::numeric, 1) || 
                    ' KM. [Repair ID: ' || substring(q_row.repair_request_id::text from 1 for 8) || ']';
      END IF;

      INSERT INTO public.notifications (user_id, title, message, notification_type, is_read)
      VALUES (tech_record.profile_id, title_text, msg_text, 'System', false);
    END LOOP;

    -- Mark dispatch queue row as processed
    UPDATE public.dispatch_queue
    SET processed = true
    WHERE id = q_row.queue_id;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.process_dispatch_queue() TO anon, authenticated, service_role;

-- 3. Create handle_new_repair_dispatch trigger function (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.handle_new_repair_dispatch()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert into dispatch_queue for tracking
  INSERT INTO public.dispatch_queue (repair_request_id, round, escalate_at, processed)
  VALUES (
    NEW.id,
    1,
    timezone('utc'::text, now()) + interval '60 seconds',
    false
  )
  ON CONFLICT DO NOTHING;

  -- Instantly execute process_dispatch_queue in same transaction
  BEGIN
    PERFORM public.process_dispatch_queue();
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'process_dispatch_queue exception: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.handle_new_repair_dispatch() TO anon, authenticated, service_role;

-- 4. Drop duplicate triggers and attach single canonical AFTER INSERT trigger
DROP TRIGGER IF EXISTS trigger_new_repair_dispatch ON public.repair_requests;
DROP TRIGGER IF EXISTS trigger_handle_new_repair_dispatch ON public.repair_requests;

CREATE TRIGGER trigger_handle_new_repair_dispatch
  AFTER INSERT ON public.repair_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_repair_dispatch();

NOTIFY pgrst, 'reload schema';

COMMIT;
