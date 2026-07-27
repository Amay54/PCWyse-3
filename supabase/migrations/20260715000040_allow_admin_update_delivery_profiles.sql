BEGIN;

-- Allow admins to insert/update delivery partner profiles (matching profiles and technician_profiles RLS)
DROP POLICY IF EXISTS "Allow insert delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow insert delivery partner profiles" ON public.delivery_partner_profiles
  FOR INSERT WITH CHECK (
    auth.uid() = id OR
    auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin')
  );

DROP POLICY IF EXISTS "Allow update delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow update delivery partner profiles" ON public.delivery_partner_profiles
  FOR UPDATE USING (
    auth.uid() = id OR
    auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin')
  ) WITH CHECK (
    auth.uid() = id OR
    auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin')
  );

COMMIT;
