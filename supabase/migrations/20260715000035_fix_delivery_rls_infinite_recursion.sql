-- Migration 35: Fix Postgres RLS Infinite Recursion on repair_requests and delivery_offers

BEGIN;

-- 1. Replace repair_requests policy without circular subquery to delivery_offers
DROP POLICY IF EXISTS "Allow delivery partners to view repair_requests for delivery" ON public.repair_requests;
CREATE POLICY "Allow delivery partners to view repair_requests for delivery"
  ON public.repair_requests FOR SELECT
  TO authenticated, service_role
  USING (
    customer_id = auth.uid() OR
    delivery_required = true OR
    service_flow = 'PickupRequired' OR
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      WHERE tp.id = public.repair_requests.technician_id AND tp.profile_id = auth.uid()
    )
  );

-- 2. Replace delivery_offers policy with direct check on delivery_partner_id (breaking recursion)
DROP POLICY IF EXISTS "Allow delivery partners to view and update own delivery_offers" ON public.delivery_offers;
CREATE POLICY "Allow delivery partners to view and update own delivery_offers"
  ON public.delivery_offers FOR ALL
  TO authenticated, service_role
  USING (
    delivery_partner_id = auth.uid()
  )
  WITH CHECK (
    delivery_partner_id = auth.uid()
  );

-- 3. Replace delivery_assignments policy with direct check on delivery_partner_id (breaking recursion)
DROP POLICY IF EXISTS "Allow delivery partners to view and update own delivery_assignments" ON public.delivery_assignments;
CREATE POLICY "Allow delivery partners to view and update own delivery_assignments"
  ON public.delivery_assignments FOR ALL
  TO authenticated, service_role
  USING (
    delivery_partner_id = auth.uid()
  )
  WITH CHECK (
    delivery_partner_id = auth.uid()
  );

NOTIFY pgrst, 'reload schema';

COMMIT;
