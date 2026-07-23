-- Migration 37: Fix delivery_offers INSERT RLS
-- 
-- ROOT CAUSE:
--   Migration 35 replaced the permissive INSERT policy (WITH CHECK (true))
--   with an ALL policy (WITH CHECK (delivery_partner_id = auth.uid())).
--
--   The dispatch engine runs as the TECHNICIAN and inserts a delivery_offer
--   where delivery_partner_id = <courier_uuid>.
--   auth.uid() = technician_uuid ≠ courier_uuid → RLS check fails with 42501.
--
--   This means NO delivery_offers are ever created, so the courier dashboard
--   always shows 0 Incoming Dispatch Offers.
--
-- FIX:
--   Split the policy into two:
--   1. INSERT: any authenticated user can insert (dispatch engine writes courier offers)
--   2. SELECT/UPDATE/DELETE: only the targeted courier (delivery_partner_id = auth.uid())
--      OR the technician/customer associated with the repair can view/modify.

BEGIN;

-- Drop the ALL policy from migration 35 that blocked inserts
DROP POLICY IF EXISTS "Allow delivery partners to view and update own delivery_offers" ON public.delivery_offers;

-- Drop the INSERT-only policy from migration 34 (superseded)
DROP POLICY IF EXISTS "Allow authenticated to insert delivery_offers" ON public.delivery_offers;

-- ── NEW POLICY 1: INSERT ──────────────────────────────────────────────────────
-- Any authenticated user (technician, dispatcher, system) can insert a
-- delivery_offer targeting any delivery partner.
CREATE POLICY "delivery_offers_insert_any_authenticated"
  ON public.delivery_offers FOR INSERT
  TO authenticated, service_role
  WITH CHECK (true);

-- ── NEW POLICY 2: SELECT ──────────────────────────────────────────────────────
-- Delivery partner can see their own offers.
-- Technician and customer can also see offers for their repair.
CREATE POLICY "delivery_offers_select_own_or_related"
  ON public.delivery_offers FOR SELECT
  TO authenticated, service_role
  USING (
    delivery_partner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.id = public.delivery_offers.repair_request_id
        AND (
          rr.customer_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.technician_profiles tp
            WHERE tp.id = rr.technician_id AND tp.profile_id = auth.uid()
          )
        )
    )
  );

-- ── NEW POLICY 3: UPDATE ──────────────────────────────────────────────────────
-- Only the targeted delivery partner can accept/reject their own offer.
-- Also allow the technician and customer to update (e.g. mark Expired).
CREATE POLICY "delivery_offers_update_own_or_related"
  ON public.delivery_offers FOR UPDATE
  TO authenticated, service_role
  USING (
    delivery_partner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.id = public.delivery_offers.repair_request_id
        AND (
          rr.customer_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.technician_profiles tp
            WHERE tp.id = rr.technician_id AND tp.profile_id = auth.uid()
          )
        )
    )
  )
  WITH CHECK (true);

-- ── delivery_assignments: same split ─────────────────────────────────────────
-- The claimDeliveryOffer function inserts a delivery_assignment as the COURIER
-- (after setSession), so that INSERT is fine. But the engine also sets partner
-- status, which runs as the technician — keep INSERT open.

DROP POLICY IF EXISTS "Allow delivery partners to view and update own delivery_assignments" ON public.delivery_assignments;
DROP POLICY IF EXISTS "Allow authenticated to insert delivery_assignments" ON public.delivery_assignments;

CREATE POLICY "delivery_assignments_insert_any_authenticated"
  ON public.delivery_assignments FOR INSERT
  TO authenticated, service_role
  WITH CHECK (true);

CREATE POLICY "delivery_assignments_select_own_or_related"
  ON public.delivery_assignments FOR SELECT
  TO authenticated, service_role
  USING (
    delivery_partner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.id = public.delivery_assignments.repair_request_id
        AND (
          rr.customer_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.technician_profiles tp
            WHERE tp.id = rr.technician_id AND tp.profile_id = auth.uid()
          )
        )
    )
  );

CREATE POLICY "delivery_assignments_update_own_or_related"
  ON public.delivery_assignments FOR UPDATE
  TO authenticated, service_role
  USING (
    delivery_partner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.id = public.delivery_assignments.repair_request_id
        AND (
          rr.customer_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.technician_profiles tp
            WHERE tp.id = rr.technician_id AND tp.profile_id = auth.uid()
          )
        )
    )
  )
  WITH CHECK (true);

NOTIFY pgrst, 'reload schema';

COMMIT;
