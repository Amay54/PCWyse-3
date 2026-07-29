-- Migration: 20260729000002_profile_rls_hardening.sql
-- Description: Idempotent RLS Policy Hardening for Profile Module and Storage Buckets

BEGIN;

-- =========================================================
-- 1. PROFILES TABLE RLS POLICIES
-- =========================================================
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Allow select profiles" ON public.profiles;
CREATE POLICY "Allow select profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid() OR
    auth_user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Allow update profiles" ON public.profiles;
CREATE POLICY "Allow update profiles"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (
    id = auth.uid() OR
    auth_user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  )
  WITH CHECK (
    id = auth.uid() OR
    auth_user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- =========================================================
-- 2. TECHNICIAN PROFILES TABLE RLS POLICIES
-- =========================================================
ALTER TABLE IF EXISTS public.technician_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow select technician profiles" ON public.technician_profiles;
CREATE POLICY "Allow select technician profiles"
  ON public.technician_profiles FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow insert technician profiles" ON public.technician_profiles;
CREATE POLICY "Allow insert technician profiles"
  ON public.technician_profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    profile_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = profile_id AND p.auth_user_id = auth.uid()) OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "Allow update technician profiles" ON public.technician_profiles;
CREATE POLICY "Allow update technician profiles"
  ON public.technician_profiles FOR UPDATE
  TO authenticated
  USING (
    profile_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = profile_id AND p.auth_user_id = auth.uid()) OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  )
  WITH CHECK (
    profile_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = profile_id AND p.auth_user_id = auth.uid()) OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- =========================================================
-- 3. DELIVERY PARTNER PROFILES TABLE RLS POLICIES
-- =========================================================
ALTER TABLE IF EXISTS public.delivery_partner_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow select delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow select delivery partner profiles"
  ON public.delivery_partner_profiles FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow insert delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow insert delivery partner profiles"
  ON public.delivery_partner_profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = id AND p.auth_user_id = auth.uid()) OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "Allow update delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow update delivery partner profiles"
  ON public.delivery_partner_profiles FOR UPDATE
  TO authenticated
  USING (
    id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = id AND p.auth_user_id = auth.uid()) OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  )
  WITH CHECK (
    id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = id AND p.auth_user_id = auth.uid()) OR
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- =========================================================
-- 4. STORAGE OBJECTS RLS POLICIES (PROFILE IMAGES & DOCUMENTS)
-- =========================================================
ALTER TABLE IF EXISTS storage.objects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated insert storage profile-images" ON storage.objects;
CREATE POLICY "Allow authenticated insert storage profile-images" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'profile-images' AND (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  )
);

DROP POLICY IF EXISTS "Allow authenticated update storage profile-images" ON storage.objects;
CREATE POLICY "Allow authenticated update storage profile-images" ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'profile-images' AND (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  )
);

COMMIT;
