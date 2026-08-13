-- Migration: 20260813000006_onsite_customer_privacy_rls.sql
-- Description: Non-recursive SECURITY DEFINER RLS functions for profiles and customer_addresses

BEGIN;

-- 1. SECURITY DEFINER function for reading profiles (bypasses RLS recursion)
CREATE OR REPLACE FUNCTION public.can_read_profile(target_profile_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT 
    -- 1. Self profile check
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = target_profile_id AND (id = auth.uid() OR auth_user_id = auth.uid())
    )
    OR
    -- 2. Admin check
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE (id = auth.uid() OR auth_user_id = auth.uid()) AND role = 'admin'
    )
    OR
    -- 3. Assigned technician for OnsiteRepair job can read customer's profile
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      JOIN public.technician_profiles tp ON tp.id = rr.technician_id
      WHERE rr.customer_id = target_profile_id
        AND (tp.profile_id = auth.uid() OR tp.id = auth.uid())
        AND rr.service_flow = 'OnsiteRepair'
    )
    OR
    -- 4. Assigned delivery partner for a pickup/return job can read customer's profile
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.customer_id = target_profile_id
        AND rr.delivery_partner_id = auth.uid()
        AND (rr.service_flow = 'PickupRequired' OR rr.delivery_required = true)
    );
$$;

-- 2. SECURITY DEFINER function for reading customer addresses (bypasses RLS recursion)
CREATE OR REPLACE FUNCTION public.can_read_customer_address(target_address_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT 
    -- 1. Owner of address
    EXISTS (
      SELECT 1 FROM public.customer_addresses 
      WHERE id = target_address_id AND customer_id = auth.uid()
    )
    OR
    -- 2. Admin
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE (id = auth.uid() OR auth_user_id = auth.uid()) AND role = 'admin'
    )
    OR
    -- 3. Assigned technician for OnsiteRepair job
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      JOIN public.technician_profiles tp ON tp.id = rr.technician_id
      WHERE rr.pickup_address_id = target_address_id
        AND (tp.profile_id = auth.uid() OR tp.id = auth.uid())
        AND rr.service_flow = 'OnsiteRepair'
    )
    OR
    -- 4. Candidate technician with Pending offer
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      JOIN public.technician_offers o ON o.repair_request_id = rr.id
      JOIN public.technician_profiles tp ON tp.id = o.technician_id
      WHERE rr.pickup_address_id = target_address_id
        AND (tp.profile_id = auth.uid() OR tp.id = auth.uid())
        AND o.status = 'Pending'
    )
    OR
    -- 5. Assigned delivery partner
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.pickup_address_id = target_address_id
        AND rr.delivery_partner_id = auth.uid()
        AND (rr.service_flow = 'PickupRequired' OR rr.delivery_required = true)
    );
$$;

-- 3. Update RLS policy on public.profiles
DROP POLICY IF EXISTS "Allow select profiles" ON public.profiles;

CREATE POLICY "Allow select profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid() OR
    auth_user_id = auth.uid() OR
    public.can_read_profile(id)
  );

-- 4. Update RLS policy on public.customer_addresses
DROP POLICY IF EXISTS "Allow candidate technicians to view customer_addresses" ON public.customer_addresses;
DROP POLICY IF EXISTS "Allow select customer_addresses" ON public.customer_addresses;

CREATE POLICY "Allow select customer_addresses"
  ON public.customer_addresses FOR SELECT
  TO authenticated
  USING (
    customer_id = auth.uid() OR
    public.can_read_customer_address(id)
  );

GRANT EXECUTE ON FUNCTION public.can_read_profile(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_read_customer_address(uuid) TO authenticated, service_role;
GRANT ALL ON public.profiles TO anon, authenticated, service_role;
GRANT ALL ON public.customer_addresses TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
