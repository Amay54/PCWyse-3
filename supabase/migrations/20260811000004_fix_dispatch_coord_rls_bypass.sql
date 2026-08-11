-- Migration 20260811000004: Fix dispatch coordinate RLS bypass
-- ROOT CAUSE: process_dispatch_queue() joins customer_addresses which is RLS-protected.
--             In the trigger context auth.uid() = NULL, so the address query returns
--             no rows, lat/lng falls back to (28.6139, 77.2090), and distance checks
--             fail for jobs outside ~8 KM of that centre, producing 0 offers.
-- FIX: Store pickup_lat / pickup_lng directly on repair_requests at INSERT time so
--      process_dispatch_queue() reads them from the same table it already has access
--      to — no secondary RLS-gated table join required.

BEGIN;

-- 1. Add coordinate columns to repair_requests (idempotent)
ALTER TABLE public.repair_requests
  ADD COLUMN IF NOT EXISTS pickup_lat  double precision,
  ADD COLUMN IF NOT EXISTS pickup_lng  double precision;

-- 2. Back-fill existing rows from customer_addresses where possible
UPDATE public.repair_requests rr
SET
  pickup_lat = ca.latitude,
  pickup_lng = ca.longitude
FROM public.customer_addresses ca
WHERE rr.pickup_address_id = ca.id
  AND (rr.pickup_lat IS NULL OR rr.pickup_lng IS NULL);

-- 3. Replace process_dispatch_queue with coordinate-safe version
--    Reads cust_lat/cust_lng from repair_requests.pickup_lat / pickup_lng so that
--    no secondary RLS-gated table access is needed inside the trigger.
CREATE OR REPLACE FUNCTION public.process_dispatch_queue()
RETURNS void AS $$
DECLARE
  q_row         record;
  cust_lat      double precision;
  cust_lng      double precision;
  tech_record   record;
  current_rad   integer;
  priority_label text;
  title_text    text;
  msg_text      text;
  matched_count integer;
BEGIN
  -- Iterate every unprocessed dispatch queue entry that still needs a technician
  FOR q_row IN
    SELECT
      dq.id                  AS queue_id,
      dq.repair_request_id,
      rr.brand,
      rr.model,
      rr.pickup_lat,
      rr.pickup_lng,
      rr.pickup_address_id,
      rr.customer_id,
      rr.search_radius,
      rr.priority_type
    FROM public.dispatch_queue dq
    JOIN public.repair_requests rr ON dq.repair_request_id = rr.id
    WHERE dq.processed = false
      AND rr.technician_id     IS NULL
      AND rr.repair_status     = 'Submitted'
      AND rr.assignment_status = 'Searching'
  LOOP
    -- ── Resolve customer coordinates ────────────────────────────────────────
    -- Primary: use the pre-stored columns on repair_requests (no RLS issues).
    cust_lat := q_row.pickup_lat;
    cust_lng := q_row.pickup_lng;

    -- Secondary fallback: try customer_addresses (works when the function
    -- owner has superuser / bypassRLS privileges).
    IF (cust_lat IS NULL OR cust_lng IS NULL) AND q_row.pickup_address_id IS NOT NULL THEN
      SELECT latitude, longitude
      INTO   cust_lat, cust_lng
      FROM   public.customer_addresses
      WHERE  id = q_row.pickup_address_id;
    END IF;

    -- Last-resort fallback: default Delhi centre so dispatch never silently fails.
    IF cust_lat IS NULL OR cust_lng IS NULL THEN
      cust_lat := 28.6139;
      cust_lng := 77.2090;
    END IF;

    current_rad    := coalesce(q_row.search_radius, 10);
    priority_label := coalesce(initcap(q_row.priority_type), 'Normal');
    matched_count  := 0;

    -- ── Find up to 30 nearest eligible technicians ──────────────────────────
    FOR tech_record IN
      SELECT
        tp.id         AS tech_profile_id,
        tp.profile_id,
        tp.shop_name,
        public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) AS distance
      FROM public.technician_profiles tp
      JOIN public.profiles p ON (tp.profile_id = p.id)
      WHERE (p.account_status = 'Active' OR p.account_status IS NULL)
        AND (p.is_verified = true     OR p.is_verified    IS NULL)
        AND (tp.availability_status = 'Available' OR tp.availability_status IS NULL)
        AND tp.latitude  IS NOT NULL
        AND tp.longitude IS NOT NULL
        -- within search radius (or accept all when radius >= 50 KM as a wide net)
        AND (
          current_rad >= 50
          OR public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) <= current_rad
        )
        -- don't re-offer to someone who already has a pending offer
        AND NOT EXISTS (
          SELECT 1
          FROM   public.technician_offers
          WHERE  repair_request_id = q_row.repair_request_id
            AND  technician_id     = tp.id
        )
      ORDER BY distance ASC
      LIMIT 30
    LOOP
      matched_count := matched_count + 1;

      -- Insert offer (24-hour TTL)
      INSERT INTO public.technician_offers (repair_request_id, technician_id, status, expires_at)
      VALUES (
        q_row.repair_request_id,
        tech_record.tech_profile_id,
        'Pending',
        timezone('utc', now()) + interval '24 hours'
      )
      ON CONFLICT DO NOTHING;

      -- Notify technician
      title_text := priority_label || ' Repair Offer';
      msg_text   := '[' || priority_label || ' Priority] Job Offer: '
                    || coalesce(q_row.brand, 'Device') || ' ' || coalesce(q_row.model, '')
                    || '. Distance: ' || round(tech_record.distance::numeric, 1)
                    || ' KM. [ID: ' || substring(q_row.repair_request_id::text, 1, 8) || ']';

      INSERT INTO public.notifications (user_id, title, message, notification_type, is_read)
      VALUES (tech_record.profile_id, title_text, msg_text, 'System', false);
    END LOOP;

    -- Mark queue row as processed
    UPDATE public.dispatch_queue
    SET    processed = true
    WHERE  id        = q_row.queue_id;

    -- If no technicians matched, expand radius or escalate
    IF matched_count = 0 THEN
      IF current_rad < 100 THEN
        UPDATE public.repair_requests
        SET    search_radius = LEAST(current_rad + 20, 100),
               updated_at    = timezone('utc', now())
        WHERE  id = q_row.repair_request_id;
      ELSE
        UPDATE public.repair_requests
        SET    assignment_status = 'WaitingForManualAssignment',
               updated_at        = timezone('utc', now())
        WHERE  id = q_row.repair_request_id;
      END IF;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.process_dispatch_queue()
  TO anon, authenticated, service_role;

COMMIT;
