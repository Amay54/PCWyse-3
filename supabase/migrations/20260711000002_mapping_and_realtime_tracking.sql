BEGIN;

-- 1. Alter delivery_tracking table to add extended coordinates logging columns
ALTER TABLE public.delivery_tracking ADD COLUMN IF NOT EXISTS delivery_partner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.delivery_tracking ADD COLUMN IF NOT EXISTS repair_request_id uuid REFERENCES public.repair_requests(id) ON DELETE CASCADE;
ALTER TABLE public.delivery_tracking ADD COLUMN IF NOT EXISTS speed double precision;
ALTER TABLE public.delivery_tracking ADD COLUMN IF NOT EXISTS heading double precision;
ALTER TABLE public.delivery_tracking ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT timezone('utc'::text, now());

-- 2. Create security definer helper functions to bypass RLS policies checks on joined tables and prevent recursion
CREATE OR REPLACE FUNCTION public.can_access_tracking_pings(
  p_assignment_id uuid,
  p_user_id uuid
) 
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 
    FROM public.profiles p
    JOIN public.delivery_assignments a ON p.id = a.delivery_partner_id OR p.id = (
      SELECT customer_id FROM public.repair_requests WHERE id = a.repair_request_id
    ) OR p.id = (
      SELECT tp.profile_id 
      FROM public.technician_profiles tp 
      JOIN public.repair_requests rr ON rr.technician_id = tp.id 
      WHERE rr.id = a.repair_request_id
    )
    WHERE a.id = p_assignment_id AND p.auth_user_id = p_user_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_delivery_partner(
  p_assignment_id uuid,
  p_user_id uuid
) 
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 
    FROM public.profiles p 
    JOIN public.delivery_assignments a ON p.id = a.delivery_partner_id 
    WHERE a.id = p_assignment_id AND p.auth_user_id = p_user_id
  );
END;
$$;

-- 3. Drop the unsafe USING (true) RLS policies on delivery_tracking
DROP POLICY IF EXISTS "Allow select delivery tracking coordinates" ON public.delivery_tracking;
DROP POLICY IF EXISTS "Allow insert coordinates by assigned partner" ON public.delivery_tracking;

-- 4. Implement secure RLS policies referencing the helper functions
CREATE POLICY "Allow select delivery tracking coordinates" ON public.delivery_tracking 
FOR SELECT USING (
  coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin' OR
  public.can_access_tracking_pings(assignment_id, auth.uid())
);

CREATE POLICY "Allow insert coordinates by assigned partner" ON public.delivery_tracking 
FOR INSERT WITH CHECK (
  coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin' OR
  public.is_assigned_delivery_partner(assignment_id, auth.uid())
);

-- 5. Enable Supabase Realtime replication on delivery_tracking
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'delivery_tracking'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_tracking;
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Gracefully skip if supabase_realtime publication is not configured
  NULL;
END $$;

COMMIT;
