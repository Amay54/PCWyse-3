-- Fix RLS policy on repair_requests to allow technicians and delivery partners with pending offers to view the request
BEGIN;

DROP POLICY IF EXISTS "Allow customer view own requests" ON public.repair_requests;

CREATE POLICY "Allow customer view own requests" ON public.repair_requests FOR SELECT USING (
  -- Customer who created request
  auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE id = customer_id) OR
  -- Assigned technician
  auth.uid() IN (SELECT auth_user_id FROM public.profiles p JOIN public.technician_profiles t ON p.id = t.profile_id WHERE t.id = technician_id) OR
  -- Assigned delivery partner
  auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE id = delivery_partner_id) OR
  -- Admin
  auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin') OR
  -- Technician with an active offer for this request
  EXISTS (
    SELECT 1 FROM public.technician_offers toff
    JOIN public.technician_profiles tp ON toff.technician_id = tp.id
    JOIN public.profiles p ON tp.profile_id = p.id
    WHERE toff.repair_request_id = public.repair_requests.id
      AND p.auth_user_id = auth.uid()
  ) OR
  -- Delivery partner with an active offer for this request
  EXISTS (
    SELECT 1 FROM public.delivery_offers doff
    JOIN public.profiles p ON doff.delivery_partner_id = p.id
    WHERE doff.repair_request_id = public.repair_requests.id
      AND p.auth_user_id = auth.uid()
  )
);

COMMIT;
