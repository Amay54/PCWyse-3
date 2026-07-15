BEGIN;

-- Drop existing policies
DROP POLICY IF EXISTS "Allow technician view own docs" ON public.technician_documents;
DROP POLICY IF EXISTS "Allow technician insert own docs" ON public.technician_documents;
DROP POLICY IF EXISTS "Allow technician update own docs" ON public.technician_documents;

-- 1. SELECT policy for technicians (view own docs) and admins (view all docs)
CREATE POLICY "Allow technician view own docs" ON public.technician_documents
FOR SELECT USING (
  auth.uid() IN (
    SELECT auth_user_id 
    FROM public.profiles p 
    JOIN public.technician_profiles t ON p.id = t.profile_id 
    WHERE t.id = technician_id
  ) OR
  auth.uid() IN (
    SELECT auth_user_id 
    FROM public.profiles 
    WHERE role = 'admin'
  )
);

-- 2. INSERT policy for technicians (insert own docs)
CREATE POLICY "Allow technician insert own docs" ON public.technician_documents
FOR INSERT WITH CHECK (
  auth.uid() IN (
    SELECT auth_user_id 
    FROM public.profiles p 
    JOIN public.technician_profiles t ON p.id = t.profile_id 
    WHERE t.id = technician_id
  )
);

-- 3. UPDATE policy for technicians (update own docs)
CREATE POLICY "Allow technician update own docs" ON public.technician_documents
FOR UPDATE USING (
  auth.uid() IN (
    SELECT auth_user_id 
    FROM public.profiles p 
    JOIN public.technician_profiles t ON p.id = t.profile_id 
    WHERE t.id = technician_id
  )
) WITH CHECK (
  auth.uid() IN (
    SELECT auth_user_id 
    FROM public.profiles p 
    JOIN public.technician_profiles t ON p.id = t.profile_id 
    WHERE t.id = technician_id
  )
);

COMMIT;
