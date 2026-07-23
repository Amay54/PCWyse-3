-- Migration 36: Allow authenticated users to view public profile verification status for dispatch matching

BEGIN;

DROP POLICY IF EXISTS "Allow view public profiles for dispatch" ON public.profiles;
CREATE POLICY "Allow view public profiles for dispatch"
  ON public.profiles FOR SELECT
  TO authenticated, service_role
  USING (true);

NOTIFY pgrst, 'reload schema';

COMMIT;
