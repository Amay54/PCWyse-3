-- Migration 27: Allow candidate technicians with Pending offers to SELECT repair_requests and customer_addresses

BEGIN;

-- 1. Enable RLS on repair_requests and customer_addresses
ALTER TABLE public.repair_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

-- 2. Drop existing restrictive/duplicate SELECT policies if any
DROP POLICY IF EXISTS "Allow select repair_requests for candidate technicians" ON public.repair_requests;
DROP POLICY IF EXISTS "Allow candidate technicians to view repair_requests" ON public.repair_requests;

-- 3. Policy: Candidate technicians with a Pending offer can SELECT repair_requests
CREATE POLICY "Allow candidate technicians to view repair_requests"
  ON public.repair_requests FOR SELECT
  USING (
    customer_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      WHERE tp.id = public.repair_requests.technician_id
        AND tp.profile_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.technician_offers o
      JOIN public.technician_profiles tp ON tp.id = o.technician_id
      WHERE o.repair_request_id = public.repair_requests.id
        AND tp.profile_id = auth.uid()
        AND o.status = 'Pending'
    )
  );

-- 4. Policy: Candidate technicians with a Pending offer can SELECT customer_addresses
DROP POLICY IF EXISTS "Allow candidate technicians to view customer_addresses" ON public.customer_addresses;

CREATE POLICY "Allow candidate technicians to view customer_addresses"
  ON public.customer_addresses FOR SELECT
  USING (
    customer_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      JOIN public.technician_offers o ON o.repair_request_id = rr.id
      JOIN public.technician_profiles tp ON tp.id = o.technician_id
      WHERE rr.pickup_address_id = public.customer_addresses.id
        AND tp.profile_id = auth.uid()
        AND o.status = 'Pending'
    ) OR
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      JOIN public.technician_profiles tp ON tp.id = rr.technician_id
      WHERE rr.pickup_address_id = public.customer_addresses.id
        AND tp.profile_id = auth.uid()
    )
  );

GRANT ALL ON public.repair_requests TO anon, authenticated, service_role;
GRANT ALL ON public.customer_addresses TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
