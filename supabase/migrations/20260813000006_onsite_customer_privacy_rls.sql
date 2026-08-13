-- Migration: 20260813000006_onsite_customer_privacy_rls.sql
-- Description: Authorizes assigned technicians on OnsiteRepair jobs to SELECT customer profiles and customer addresses in Supabase RLS

BEGIN;

-- 1. Update RLS policy on public.profiles to allow assigned OnsiteRepair technicians to view customer contact info
DROP POLICY IF EXISTS "Allow select profiles" ON public.profiles;

CREATE POLICY "Allow select profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid() OR
    auth_user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin') OR
    -- Assigned technician for an OnsiteRepair job can read customer's profile (name, phone)
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      JOIN public.technician_profiles tp ON tp.id = rr.technician_id
      WHERE rr.customer_id = public.profiles.id
        AND tp.profile_id = auth.uid()
        AND (rr.service_flow = 'OnsiteRepair' OR rr.service_type = 'OnsiteRepair')
    ) OR
    -- Assigned delivery partner for a pickup/return job can read customer's profile
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.customer_id = public.profiles.id
        AND rr.delivery_partner_id = auth.uid()
        AND (rr.service_flow = 'PickupRequired' OR rr.delivery_required = true)
    )
  );

-- 2. Update RLS policy on public.customer_addresses to authorize assigned OnsiteRepair technician
DROP POLICY IF EXISTS "Allow candidate technicians to view customer_addresses" ON public.customer_addresses;
DROP POLICY IF EXISTS "Allow select customer_addresses" ON public.customer_addresses;

CREATE POLICY "Allow select customer_addresses"
  ON public.customer_addresses FOR SELECT
  TO authenticated
  USING (
    customer_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin') OR
    -- Assigned technician for an OnsiteRepair job
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      JOIN public.technician_profiles tp ON tp.id = rr.technician_id
      WHERE rr.pickup_address_id = public.customer_addresses.id
        AND tp.profile_id = auth.uid()
        AND (rr.service_flow = 'OnsiteRepair' OR rr.service_type = 'OnsiteRepair')
    ) OR
    -- Candidate technician with Pending offer
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      JOIN public.technician_offers o ON o.repair_request_id = rr.id
      JOIN public.technician_profiles tp ON tp.id = o.technician_id
      WHERE rr.pickup_address_id = public.customer_addresses.id
        AND tp.profile_id = auth.uid()
        AND o.status = 'Pending'
    ) OR
    -- Assigned delivery partner
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.pickup_address_id = public.customer_addresses.id
        AND rr.delivery_partner_id = auth.uid()
        AND (rr.service_flow = 'PickupRequired' OR rr.delivery_required = true)
    )
  );

GRANT ALL ON public.profiles TO anon, authenticated, service_role;
GRANT ALL ON public.customer_addresses TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
