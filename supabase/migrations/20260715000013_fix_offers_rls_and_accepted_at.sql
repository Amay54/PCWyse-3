-- Fix RLS policy bugs on technician_offers and delivery_offers
-- Add accepted_at column to repair_requests table

BEGIN;

-- 1. Add accepted_at timestamp with time zone column to repair_requests
ALTER TABLE public.repair_requests
  ADD COLUMN IF NOT EXISTS accepted_at timestamp with time zone;

-- 2. Correct technician_offers policies (join with profiles to compare auth.uid() with auth_user_id)
DROP POLICY IF EXISTS "Allow select technician_offers for assigned tech or admin" ON public.technician_offers;
CREATE POLICY "Allow select technician_offers for assigned tech or admin" ON public.technician_offers
  FOR SELECT USING (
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

DROP POLICY IF EXISTS "Allow update technician_offers for assigned tech or admin" ON public.technician_offers;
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

-- 3. Correct delivery_offers policies (join with profiles to compare auth.uid() with auth_user_id)
DROP POLICY IF EXISTS "Allow select delivery_offers for assigned partner or admin" ON public.delivery_offers;
CREATE POLICY "Allow select delivery_offers for assigned partner or admin" ON public.delivery_offers
  FOR SELECT USING (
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

DROP POLICY IF EXISTS "Allow update delivery_offers for assigned partner or admin" ON public.delivery_offers;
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
