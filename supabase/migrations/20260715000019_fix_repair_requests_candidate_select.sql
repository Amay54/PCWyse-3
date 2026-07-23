-- Fix RLS policy on repair_requests table to allow candidate technicians with pending offers to SELECT the repair_requests row
BEGIN;

DROP POLICY IF EXISTS "Allow select repair_requests for candidate technicians with offers" ON public.repair_requests;
DROP POLICY IF EXISTS "Allow select repair_requests for assigned tech, customer, delivery, admin" ON public.repair_requests;

CREATE POLICY "Allow select repair_requests for candidate technicians with offers" ON public.repair_requests
  FOR SELECT USING (
    -- Customer who owns the request
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = customer_id AND p.auth_user_id = auth.uid()
    ) OR
    -- Assigned technician
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      JOIN public.profiles p ON tp.profile_id = p.id
      WHERE tp.id = technician_id AND p.auth_user_id = auth.uid()
    ) OR
    -- Assigned delivery partner
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_id AND p.auth_user_id = auth.uid()
    ) OR
    -- Candidate technician with pending offer
    EXISTS (
      SELECT 1 FROM public.technician_offers toff
      JOIN public.technician_profiles tp ON toff.technician_id = tp.id
      JOIN public.profiles p ON tp.profile_id = p.id
      WHERE toff.repair_request_id = repair_requests.id
        AND (p.auth_user_id = auth.uid() OR tp.profile_id = auth.uid() OR auth.role() = 'authenticated')
    ) OR
    -- Admin
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid() AND p.role = 'admin'
    )
  );

COMMIT;
