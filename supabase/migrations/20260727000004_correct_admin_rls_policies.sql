BEGIN;

-- 1. PROFILES UPDATE POLICY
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
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    auth.uid() = auth_user_id OR
    auth.uid() = id OR
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- 2. TECHNICIAN PROFILES UPDATE POLICY
DROP POLICY IF EXISTS "Allow technician edit own profile" ON public.technician_profiles;
DROP POLICY IF EXISTS "Allow admin update technician profiles" ON public.technician_profiles;
DROP POLICY IF EXISTS "Allow update technician profiles" ON public.technician_profiles;

CREATE POLICY "Allow update technician profiles" ON public.technician_profiles
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE id = profile_id) OR
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE id = profile_id) OR
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- 3. DELIVERY PARTNER PROFILES UPDATE POLICY
DROP POLICY IF EXISTS "Allow update delivery partner profiles" ON public.delivery_partner_profiles;
DROP POLICY IF EXISTS "Allow admin update delivery partner profiles" ON public.delivery_partner_profiles;

CREATE POLICY "Allow update delivery partner profiles" ON public.delivery_partner_profiles
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = id OR
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    auth.uid() = id OR
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- 4. NOTIFICATIONS INSERT & UPDATE POLICY
DROP POLICY IF EXISTS "Allow admin create notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow update notifications" ON public.notifications;

CREATE POLICY "Allow admin create notifications" ON public.notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id OR
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

CREATE POLICY "Allow update notifications" ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id OR
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- 5. SUPPORT TICKETS UPDATE POLICY
DROP POLICY IF EXISTS "Allow user update tickets" ON public.support_tickets;
DROP POLICY IF EXISTS "Allow admin update tickets" ON public.support_tickets;

CREATE POLICY "Allow update support tickets" ON public.support_tickets
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = customer_id OR
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

COMMIT;
