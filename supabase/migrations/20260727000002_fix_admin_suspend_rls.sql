BEGIN;

-- 1. Profiles Update Policy for Admins and Users
DROP POLICY IF EXISTS "Allow user to update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Allow admin full write profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow admin update profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow update profiles" ON public.profiles;

CREATE POLICY "Allow update profiles" ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = auth_user_id OR
    auth.uid() = id OR
    auth.uid() IN (SELECT p.auth_user_id FROM public.profiles p WHERE p.role = 'admin') OR
    coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
  )
  WITH CHECK (
    auth.uid() = auth_user_id OR
    auth.uid() = id OR
    auth.uid() IN (SELECT p.auth_user_id FROM public.profiles p WHERE p.role = 'admin') OR
    coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
  );

-- 2. Technician Profiles Update Policy for Admins and Technicians
DROP POLICY IF EXISTS "Allow technician edit own profile" ON public.technician_profiles;
DROP POLICY IF EXISTS "Allow admin update technician profiles" ON public.technician_profiles;
DROP POLICY IF EXISTS "Allow update technician profiles" ON public.technician_profiles;

CREATE POLICY "Allow update technician profiles" ON public.technician_profiles
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE id = profile_id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin') OR
    coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
  )
  WITH CHECK (
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE id = profile_id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin') OR
    coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
  );

-- 3. Delivery Partner Profiles Update Policy for Admins and Delivery Partners
DROP POLICY IF EXISTS "Allow update delivery partner profiles" ON public.delivery_partner_profiles;
DROP POLICY IF EXISTS "Allow admin update delivery partner profiles" ON public.delivery_partner_profiles;

CREATE POLICY "Allow update delivery partner profiles" ON public.delivery_partner_profiles
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = id OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin') OR
    coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
  )
  WITH CHECK (
    auth.uid() = id OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin') OR
    coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
  );

COMMIT;
