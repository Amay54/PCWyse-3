-- Fix RLS policy on customer_addresses to allow candidate technicians and delivery partners with pending offers to select pickup address details
BEGIN;

DROP POLICY IF EXISTS "Allow customer view own addresses" ON public.customer_addresses;

CREATE POLICY "Allow customer view own addresses" ON public.customer_addresses FOR SELECT USING (
  -- Customer who created address
  auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE id = customer_id) OR
  -- Admin
  auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin') OR
  -- Assigned technician OR technician with an active/pending offer for this repair
  EXISTS (
    SELECT 1 FROM public.repair_requests r
    JOIN public.technician_profiles tp ON (
      r.technician_id = tp.id OR EXISTS (
        SELECT 1 FROM public.technician_offers toff 
        WHERE toff.repair_request_id = r.id AND toff.technician_id = tp.id
      )
    )
    JOIN public.profiles p ON tp.profile_id = p.id
    WHERE r.pickup_address_id = public.customer_addresses.id
      AND p.auth_user_id = auth.uid()
  ) OR
  -- Assigned delivery partner OR delivery partner with an active/pending offer for this repair
  EXISTS (
    SELECT 1 FROM public.repair_requests r
    JOIN public.profiles p ON (
      r.delivery_partner_id = p.id OR EXISTS (
        SELECT 1 FROM public.delivery_offers doff 
        WHERE doff.repair_request_id = r.id AND doff.delivery_partner_id = p.id
      )
    )
    WHERE r.pickup_address_id = public.customer_addresses.id
      AND p.auth_user_id = auth.uid()
  )
);

COMMIT;
