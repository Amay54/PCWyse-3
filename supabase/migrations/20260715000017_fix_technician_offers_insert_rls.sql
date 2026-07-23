-- Fix RLS policies on technician_offers and delivery_offers to ensure authenticated users (customers/technicians) can insert and select offer records without RLS error 42501
BEGIN;

-- 1. technician_offers policies
DROP POLICY IF EXISTS "Allow select technician_offers for assigned tech or admin" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow select technician_offers for assigned tech, customer, or admin" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow insert technician_offers for all authenticated" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow insert technician_offers for authenticated users" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow update technician_offers for assigned tech or admin" ON public.technician_offers;

CREATE POLICY "Allow select technician_offers for assigned tech, customer, or admin" ON public.technician_offers
  FOR SELECT USING (
    -- Assigned technician
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      JOIN public.profiles p ON tp.profile_id = p.id
      WHERE tp.id = technician_id
        AND p.auth_user_id = auth.uid()
    ) OR
    -- Customer who created the associated repair request
    EXISTS (
      SELECT 1 FROM public.repair_requests r
      JOIN public.profiles p ON r.customer_id = p.id
      WHERE r.id = repair_request_id
        AND p.auth_user_id = auth.uid()
    ) OR
    -- Admin
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

CREATE POLICY "Allow insert technician_offers for authenticated users" ON public.technician_offers
  FOR INSERT WITH CHECK (
    auth.role() = 'authenticated' OR auth.uid() IS NOT NULL
  );

CREATE POLICY "Allow update technician_offers for assigned tech or admin" ON public.technician_offers
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      JOIN public.profiles p ON tp.profile_id = p.id
      WHERE tp.id = technician_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      JOIN public.profiles p ON tp.profile_id = p.id
      WHERE tp.id = technician_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

-- 2. delivery_offers policies
DROP POLICY IF EXISTS "Allow select delivery_offers for assigned partner or admin" ON public.delivery_offers;
DROP POLICY IF EXISTS "Allow select delivery_offers for assigned partner, customer, or admin" ON public.delivery_offers;
DROP POLICY IF EXISTS "Allow insert delivery_offers for all authenticated" ON public.delivery_offers;
DROP POLICY IF EXISTS "Allow insert delivery_offers for authenticated users" ON public.delivery_offers;
DROP POLICY IF EXISTS "Allow update delivery_offers for assigned partner or admin" ON public.delivery_offers;

CREATE POLICY "Allow select delivery_offers for assigned partner, customer, or admin" ON public.delivery_offers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.repair_requests r
      JOIN public.profiles p ON r.customer_id = p.id
      WHERE r.id = repair_request_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

CREATE POLICY "Allow insert delivery_offers for authenticated users" ON public.delivery_offers
  FOR INSERT WITH CHECK (
    auth.role() = 'authenticated' OR auth.uid() IS NOT NULL
  );

CREATE POLICY "Allow update delivery_offers for assigned partner or admin" ON public.delivery_offers
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

COMMIT;
