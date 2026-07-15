-- Database Migration for Phase 3 — Smart Realtime Dispatch & Radius Expansion Loops
-- Safe, idempotent, and configures technician_offers, delivery_offers, and repair_requests dispatch state.

BEGIN;

-- 1. Create technician_offers table
CREATE TABLE IF NOT EXISTS public.technician_offers (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  repair_request_id uuid NOT NULL REFERENCES public.repair_requests(id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES public.technician_profiles(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('Pending', 'Accepted', 'Rejected', 'Expired')),
  expires_at timestamp with time zone NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Create delivery_offers table
CREATE TABLE IF NOT EXISTS public.delivery_offers (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  repair_request_id uuid NOT NULL REFERENCES public.repair_requests(id) ON DELETE CASCADE,
  delivery_partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('Pending', 'Accepted', 'Rejected', 'Expired')),
  expires_at timestamp with time zone NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Add dispatch state tracking columns to repair_requests
ALTER TABLE public.repair_requests
  ADD COLUMN IF NOT EXISTS search_radius integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS assignment_status text NOT NULL DEFAULT 'Searching', -- 'Searching', 'Assigned', 'Accepted', 'WaitingForManualAssignment'
  ADD COLUMN IF NOT EXISTS service_flow text NOT NULL DEFAULT 'PendingSelection' CHECK (service_flow IN ('PendingSelection', 'PickupRequired', 'OnsiteRepair')),
  ADD COLUMN IF NOT EXISTS delivery_search_radius integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS delivery_assignment_status text NOT NULL DEFAULT 'None'; -- 'None', 'Searching', 'Assigned', 'Accepted', 'WaitingForManualAssignment'

-- 4. Enable RLS on new tables
ALTER TABLE public.technician_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_offers ENABLE ROW LEVEL SECURITY;

-- 5. Policies for technician_offers
DROP POLICY IF EXISTS "Allow select technician_offers for assigned tech or admin" ON public.technician_offers;
CREATE POLICY "Allow select technician_offers for assigned tech or admin" ON public.technician_offers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      WHERE tp.id = technician_id
        AND tp.profile_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Allow insert technician_offers for all authenticated" ON public.technician_offers;
CREATE POLICY "Allow insert technician_offers for all authenticated" ON public.technician_offers
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Allow update technician_offers for assigned tech or admin" ON public.technician_offers;
CREATE POLICY "Allow update technician_offers for assigned tech or admin" ON public.technician_offers
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      WHERE tp.id = technician_id
        AND tp.profile_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      WHERE tp.id = technician_id
        AND tp.profile_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Allow delete technician_offers for admin only" ON public.technician_offers;
CREATE POLICY "Allow delete technician_offers for admin only" ON public.technician_offers
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

-- 6. Policies for delivery_offers
DROP POLICY IF EXISTS "Allow select delivery_offers for assigned partner or admin" ON public.delivery_offers;
CREATE POLICY "Allow select delivery_offers for assigned partner or admin" ON public.delivery_offers
  FOR SELECT USING (
    auth.uid() = delivery_partner_id OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Allow insert delivery_offers for all authenticated" ON public.delivery_offers;
CREATE POLICY "Allow insert delivery_offers for all authenticated" ON public.delivery_offers
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Allow update delivery_offers for assigned partner or admin" ON public.delivery_offers;
CREATE POLICY "Allow update delivery_offers for assigned partner or admin" ON public.delivery_offers
  FOR UPDATE USING (
    auth.uid() = delivery_partner_id OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  ) WITH CHECK (
    auth.uid() = delivery_partner_id OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Allow delete delivery_offers for admin only" ON public.delivery_offers;
CREATE POLICY "Allow delete delivery_offers for admin only" ON public.delivery_offers
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

COMMIT;
