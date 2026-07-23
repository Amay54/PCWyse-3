-- Migration 34: Logistics RLS Policies for Delivery Partner Matching, Offers, and Assignments

BEGIN;

-- 1. Enable RLS on logistics tables
ALTER TABLE public.delivery_partner_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_assignments ENABLE ROW LEVEL SECURITY;

-- 2. Allow authenticated users to view online delivery_partner_profiles for dispatch matching
DROP POLICY IF EXISTS "Allow view available delivery_partner_profiles for dispatch" ON public.delivery_partner_profiles;
CREATE POLICY "Allow view available delivery_partner_profiles for dispatch"
  ON public.delivery_partner_profiles FOR SELECT
  TO authenticated, service_role
  USING (true);

-- 3. Allow delivery partners to manage their own profile
DROP POLICY IF EXISTS "Allow delivery partners to manage own profile" ON public.delivery_partner_profiles;
CREATE POLICY "Allow delivery partners to manage own profile"
  ON public.delivery_partner_profiles FOR ALL
  TO authenticated, service_role
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 4. Allow delivery partners and technicians to view repair_requests for delivery
DROP POLICY IF EXISTS "Allow delivery partners to view repair_requests for delivery" ON public.repair_requests;
CREATE POLICY "Allow delivery partners to view repair_requests for delivery"
  ON public.repair_requests FOR SELECT
  TO authenticated, service_role
  USING (
    customer_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      WHERE tp.id = public.repair_requests.technician_id AND tp.profile_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.delivery_offers doff
      WHERE doff.repair_request_id = public.repair_requests.id
        AND doff.delivery_partner_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.delivery_assignments dass
      WHERE dass.repair_request_id = public.repair_requests.id
        AND dass.delivery_partner_id = auth.uid()
    ) OR
    delivery_required = true OR
    service_flow = 'PickupRequired'
  );

-- 5. Allow delivery partners to view customer_addresses for delivery
DROP POLICY IF EXISTS "Allow delivery partners to view customer_addresses for delivery" ON public.customer_addresses;
CREATE POLICY "Allow delivery partners to view customer_addresses for delivery"
  ON public.customer_addresses FOR SELECT
  TO authenticated, service_role
  USING (true);

-- 6. RLS Policies for delivery_offers
DROP POLICY IF EXISTS "Allow authenticated to insert delivery_offers" ON public.delivery_offers;
CREATE POLICY "Allow authenticated to insert delivery_offers"
  ON public.delivery_offers FOR INSERT
  TO authenticated, service_role
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delivery partners to view and update own delivery_offers" ON public.delivery_offers;
CREATE POLICY "Allow delivery partners to view and update own delivery_offers"
  ON public.delivery_offers FOR ALL
  TO authenticated, service_role
  USING (
    delivery_partner_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.id = public.delivery_offers.repair_request_id
        AND (rr.customer_id = auth.uid() OR EXISTS (
          SELECT 1 FROM public.technician_profiles tp WHERE tp.id = rr.technician_id AND tp.profile_id = auth.uid()
        ))
    )
  );

-- 7. RLS Policies for delivery_assignments
DROP POLICY IF EXISTS "Allow authenticated to insert delivery_assignments" ON public.delivery_assignments;
CREATE POLICY "Allow authenticated to insert delivery_assignments"
  ON public.delivery_assignments FOR INSERT
  TO authenticated, service_role
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delivery partners to view and update own delivery_assignments" ON public.delivery_assignments;
CREATE POLICY "Allow delivery partners to view and update own delivery_assignments"
  ON public.delivery_assignments FOR ALL
  TO authenticated, service_role
  USING (
    delivery_partner_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.id = public.delivery_assignments.repair_request_id
        AND (rr.customer_id = auth.uid() OR EXISTS (
          SELECT 1 FROM public.technician_profiles tp WHERE tp.id = rr.technician_id AND tp.profile_id = auth.uid()
        ))
    )
  );

GRANT ALL ON public.delivery_partner_profiles TO anon, authenticated, service_role;
GRANT ALL ON public.delivery_offers TO anon, authenticated, service_role;
GRANT ALL ON public.delivery_assignments TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
