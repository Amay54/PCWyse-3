-- =============================================================================
-- Migration 20260813000005: Dynamic Technician Assignment System
-- =============================================================================
-- Adds: service_mode, location_sharing_enabled, location_updated_at to
--       technician_profiles.
--
-- KEY RULES (from product spec):
--   • Onsite dispatch = sequential TOP-1 (one offer at a time)
--   • Onsite eligibility requires location_updated_at within 5 minutes
--   • Workshop fallback = broadcast top-30 (existing behaviour)
--   • Existing freelancer field is the source-of-truth for initial service_mode
--   • All dispatch enforces is_verified=true AND account_status='Active'
--
-- APPLY IN SUPABASE SQL EDITOR
-- =============================================================================

BEGIN;

-- ── 1. Add new columns to technician_profiles ───────────────────────────────

ALTER TABLE public.technician_profiles
  ADD COLUMN IF NOT EXISTS service_mode TEXT
    CHECK (service_mode IN ('OnsiteRepair', 'WorkshopRepair', 'Both'))
    DEFAULT 'WorkshopRepair',
  ADD COLUMN IF NOT EXISTS location_sharing_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ;

-- ── 2. Data-driven migration: preserve existing technician intent ─────────────
-- freelancer = true  → OnsiteRepair  (they do onsite/freelance work)
-- freelancer = false → WorkshopRepair (they run a workshop/lab)
-- Only sets service_mode where it has not been explicitly set yet.

UPDATE public.technician_profiles
SET service_mode = CASE
  WHEN freelancer = true  THEN 'OnsiteRepair'
  WHEN freelancer = false THEN 'WorkshopRepair'
  ELSE 'WorkshopRepair'
END
WHERE service_mode IS NULL
   OR service_mode = 'WorkshopRepair';   -- safe to refresh from freelancer field

-- ── 3. Replace process_dispatch_queue with priority-aware dispatch ────────────
--
-- Phase 1 (Onsite, sequential TOP-1):
--   Selects the SINGLE best onsite tech with:
--     • service_mode IN ('OnsiteRepair', 'Both')
--     • location_sharing_enabled = true
--     • location_updated_at > now() - 5 minutes
--     • availability_status = 'Available'
--     • is_verified = true  AND  account_status = 'Active'
--     • within search radius
--
-- Phase 2 (Workshop fallback, broadcast top-30):
--   If Phase 1 yields zero candidates, dispatches to up to 30
--   WorkshopRepair/Both technicians (no location freshness needed).

CREATE OR REPLACE FUNCTION public.process_dispatch_queue()
RETURNS void AS $$
DECLARE
  q_row           record;
  cust_lat        double precision;
  cust_lng        double precision;
  tech_record     record;
  current_rad     integer;
  priority_label  text;
  title_text      text;
  msg_text        text;
  matched_onsite  integer;
  matched_workshop integer;
  offer_mode      text;
BEGIN
  FOR q_row IN
    SELECT
      dq.id                AS queue_id,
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

    -- ── Resolve customer coordinates ──────────────────────────────────────
    cust_lat := q_row.pickup_lat;
    cust_lng := q_row.pickup_lng;

    IF (cust_lat IS NULL OR cust_lng IS NULL) AND q_row.pickup_address_id IS NOT NULL THEN
      SELECT latitude, longitude
      INTO   cust_lat, cust_lng
      FROM   public.customer_addresses
      WHERE  id = q_row.pickup_address_id;
    END IF;

    IF cust_lat IS NULL OR cust_lng IS NULL THEN
      cust_lat := 28.6139;   -- Delhi fallback only when no coordinates exist
      cust_lng := 77.2090;
    END IF;

    current_rad    := coalesce(q_row.search_radius, 10);
    priority_label := coalesce(initcap(q_row.priority_type), 'Normal');
    matched_onsite  := 0;
    matched_workshop := 0;

    -- ════════════════════════════════════════════════════════════════════
    -- PHASE 1 — Onsite dispatch: sequential TOP-1
    -- ════════════════════════════════════════════════════════════════════
    SELECT
      tp.id         AS tech_profile_id,
      tp.profile_id,
      tp.shop_name,
      public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) AS distance
    INTO tech_record
    FROM public.technician_profiles tp
    JOIN public.profiles p ON (tp.profile_id = p.id)
    WHERE p.account_status       = 'Active'
      AND p.is_verified          = true
      AND tp.availability_status = 'Available'
      AND tp.service_mode        IN ('OnsiteRepair', 'Both')
      AND tp.location_sharing_enabled = true
      AND tp.location_updated_at IS NOT NULL
      AND tp.location_updated_at > (now() - interval '5 minutes')
      AND tp.latitude  IS NOT NULL
      AND tp.longitude IS NOT NULL
      AND (
        current_rad >= 50
        OR public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) <= current_rad
      )
      AND (
        cardinality(coalesce(tp.supported_brands, ARRAY[]::text[])) = 0
        OR EXISTS (
          SELECT 1 FROM unnest(tp.supported_brands) b
          WHERE lower(b) = lower(q_row.brand)
        )
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.technician_offers
        WHERE repair_request_id = q_row.repair_request_id
          AND technician_id = tp.id
      )
    ORDER BY
      public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) ASC,
      coalesce(tp.average_rating, 0) DESC,
      coalesce(tp.completed_repairs, 0) DESC
    LIMIT 1;

    IF tech_record.tech_profile_id IS NOT NULL THEN
      matched_onsite := 1;
      offer_mode     := 'OnsiteRepair';

      -- Single offer: 24-hour TTL (technician has time to accept/reject)
      INSERT INTO public.technician_offers (repair_request_id, technician_id, status, expires_at)
      VALUES (
        q_row.repair_request_id,
        tech_record.tech_profile_id,
        'Pending',
        timezone('utc', now()) + interval '24 hours'
      )
      ON CONFLICT DO NOTHING;

      title_text := '[Onsite] ' || priority_label || ' Repair Offer';
      msg_text   := '[' || priority_label || ' Priority] Onsite Job: '
                    || coalesce(q_row.brand, 'Device') || ' ' || coalesce(q_row.model, '')
                    || '. Customer: ' || round(tech_record.distance::numeric, 1) || ' KM away.'
                    || ' [ID: ' || substring(q_row.repair_request_id::text, 1, 8) || ']';

      INSERT INTO public.notifications (user_id, title, message, notification_type, is_read)
      VALUES (tech_record.profile_id, title_text, msg_text, 'System', false);

    ELSE
      -- ════════════════════════════════════════════════════════════════════
      -- PHASE 2 — Workshop fallback: broadcast top-30
      -- ════════════════════════════════════════════════════════════════════
      offer_mode := 'WorkshopRepair';

      FOR tech_record IN
        SELECT
          tp.id         AS tech_profile_id,
          tp.profile_id,
          tp.shop_name,
          public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) AS distance
        FROM public.technician_profiles tp
        JOIN public.profiles p ON (tp.profile_id = p.id)
        WHERE p.account_status       = 'Active'
          AND p.is_verified          = true
          AND tp.availability_status = 'Available'
          AND tp.service_mode        IN ('WorkshopRepair', 'Both')
          AND tp.latitude  IS NOT NULL
          AND tp.longitude IS NOT NULL
          AND (
            current_rad >= 50
            OR public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) <= current_rad
          )
          AND (
            cardinality(coalesce(tp.supported_brands, ARRAY[]::text[])) = 0
            OR EXISTS (
              SELECT 1 FROM unnest(tp.supported_brands) b
              WHERE lower(b) = lower(q_row.brand)
            )
          )
          AND NOT EXISTS (
            SELECT 1 FROM public.technician_offers
            WHERE repair_request_id = q_row.repair_request_id
              AND technician_id = tp.id
          )
        ORDER BY
          public.calculate_distance(cust_lat, cust_lng, tp.latitude, tp.longitude) ASC,
          coalesce(tp.average_rating, 0) DESC,
          coalesce(tp.completed_repairs, 0) DESC
        LIMIT 30
      LOOP
        matched_workshop := matched_workshop + 1;

        INSERT INTO public.technician_offers (repair_request_id, technician_id, status, expires_at)
        VALUES (
          q_row.repair_request_id,
          tech_record.tech_profile_id,
          'Pending',
          timezone('utc', now()) + interval '24 hours'
        )
        ON CONFLICT DO NOTHING;

        title_text := '[Workshop] ' || priority_label || ' Repair Offer';
        msg_text   := '[' || priority_label || ' Priority] Workshop Job: '
                      || coalesce(q_row.brand, 'Device') || ' ' || coalesce(q_row.model, '')
                      || '. Distance: ' || round(tech_record.distance::numeric, 1) || ' KM.'
                      || ' [ID: ' || substring(q_row.repair_request_id::text, 1, 8) || ']';

        INSERT INTO public.notifications (user_id, title, message, notification_type, is_read)
        VALUES (tech_record.profile_id, title_text, msg_text, 'System', false);
      END LOOP;
    END IF;

    -- Mark queue row processed
    UPDATE public.dispatch_queue
    SET    processed = true
    WHERE  id        = q_row.queue_id;

    -- If zero matches in both phases, expand radius or escalate
    IF matched_onsite = 0 AND matched_workshop = 0 THEN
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

-- ── 4. Verify columns exist ──────────────────────────────────────────────────
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name   = 'technician_profiles'
  AND column_name  IN ('service_mode', 'location_sharing_enabled', 'location_updated_at')
ORDER BY column_name;

COMMIT;
