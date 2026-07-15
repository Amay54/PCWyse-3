BEGIN;

-- 1. Create INSERT RLS policy for technician_profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'technician_profiles' AND policyname = 'Allow technician insert own profile'
  ) THEN
    CREATE POLICY "Allow technician insert own profile" ON public.technician_profiles
      FOR INSERT WITH CHECK (auth.uid() in (SELECT auth_user_id FROM public.profiles WHERE id = profile_id));
  END IF;
END
$$;

-- 2. Drop NOT NULL constraint on delivery_tracking.assignment_id
ALTER TABLE public.delivery_tracking ALTER COLUMN assignment_id DROP NOT NULL;

-- 3. Create RLS policies for technician coordinates in delivery_tracking
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'delivery_tracking' AND policyname = 'Allow insert coordinates by assigned technician'
  ) THEN
    CREATE POLICY "Allow insert coordinates by assigned technician" ON public.delivery_tracking
      FOR INSERT WITH CHECK (
        auth.uid() IN (
          SELECT p.auth_user_id 
          FROM public.profiles p
          JOIN public.technician_profiles tp ON p.id = tp.profile_id
          JOIN public.repair_requests rr ON tp.id = rr.technician_id
          WHERE rr.id = repair_request_id
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'delivery_tracking' AND policyname = 'Allow select coordinates by participants'
  ) THEN
    CREATE POLICY "Allow select coordinates by participants" ON public.delivery_tracking
      FOR SELECT USING (
        auth.uid() IN (
          SELECT auth_user_id 
          FROM public.profiles 
          WHERE id IN (
            SELECT customer_id FROM public.repair_requests WHERE id = repair_request_id
            UNION
            SELECT p.id 
            FROM public.profiles p 
            JOIN public.technician_profiles tp ON p.id = tp.profile_id 
            JOIN public.repair_requests rr ON tp.id = rr.technician_id 
            WHERE rr.id = repair_request_id
          )
        )
      );
  END IF;
END
$$;

-- 4. Create SELECT RLS policy on payments for assigned technicians
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'payments' AND policyname = 'Allow select payments by assigned technician'
  ) THEN
    CREATE POLICY "Allow select payments by assigned technician" ON public.payments
      FOR SELECT USING (
        auth.uid() IN (
          SELECT p.auth_user_id 
          FROM public.profiles p
          JOIN public.technician_profiles tp ON p.id = tp.profile_id
          JOIN public.repair_requests rr ON tp.id = rr.technician_id
          WHERE rr.id = repair_request_id
        )
      );
  END IF;
END
$$;

COMMIT;
