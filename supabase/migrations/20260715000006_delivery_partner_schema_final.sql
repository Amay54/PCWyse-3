-- Final Database Schema Migration for Phase 3 — Delivery Partner Portal & Logistics Engine
-- Safe, idempotent, and compatible with profiles, repair_requests, delivery_assignments, delivery_tracking, and notifications.

BEGIN;

-- 1. Helper trigger function for updating updated_at columns
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Create delivery_partner_profiles table
CREATE TABLE IF NOT EXISTS public.delivery_partner_profiles (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_type text NOT NULL,
  vehicle_number text NOT NULL,
  driving_license_number text,
  insurance_policy_number text,
  rc_number text,
  bank_name text,
  bank_account_number text,
  bank_ifsc_code text,
  upi_id text,
  availability text NOT NULL DEFAULT 'Offline' CHECK (availability IN ('Online', 'Offline')),
  current_status text NOT NULL DEFAULT 'Available' CHECK (current_status IN ('Available', 'Busy')),
  operating_radius double precision NOT NULL DEFAULT 10.0,
  live_gps_enabled boolean NOT NULL DEFAULT false,
  latitude double precision,
  longitude double precision,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Create indexes on delivery_partner_profiles
CREATE INDEX IF NOT EXISTS idx_delivery_partner_profiles_availability ON public.delivery_partner_profiles(availability);
CREATE INDEX IF NOT EXISTS idx_delivery_partner_profiles_current_status ON public.delivery_partner_profiles(current_status);

-- 4. Enable RLS on delivery_partner_profiles
ALTER TABLE public.delivery_partner_profiles ENABLE ROW LEVEL SECURITY;

-- 5. Create RLS policies for delivery_partner_profiles
DROP POLICY IF EXISTS "Allow select delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow select delivery partner profiles" ON public.delivery_partner_profiles
  FOR SELECT USING (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = delivery_partner_profiles.id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin')
  );

DROP POLICY IF EXISTS "Allow insert delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow insert delivery partner profiles" ON public.delivery_partner_profiles
  FOR INSERT WITH CHECK (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = id)
  );

DROP POLICY IF EXISTS "Allow update delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow update delivery partner profiles" ON public.delivery_partner_profiles
  FOR UPDATE USING (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin')
  ) WITH CHECK (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin')
  );

DROP POLICY IF EXISTS "Allow delete delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow delete delivery partner profiles" ON public.delivery_partner_profiles
  FOR DELETE USING (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin')
  );

-- 6. Setup updated_at trigger for delivery_partner_profiles
DROP TRIGGER IF EXISTS handle_updated_at_delivery_partner_profiles ON public.delivery_partner_profiles;
CREATE TRIGGER handle_updated_at_delivery_partner_profiles
  BEFORE UPDATE ON public.delivery_partner_profiles
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();


-- 7. Create delivery_documents table
CREATE TABLE IF NOT EXISTS public.delivery_documents (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  delivery_partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('License', 'RC', 'Insurance', 'Police', 'Photo')),
  file_url text NOT NULL,
  verification_status text NOT NULL DEFAULT 'Pending' CHECK (verification_status IN ('Pending', 'Approved', 'Rejected')),
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_delivery_partner_doc UNIQUE (delivery_partner_id, document_type)
);

-- 8. Create indexes on delivery_documents
CREATE INDEX IF NOT EXISTS idx_delivery_documents_partner ON public.delivery_documents(delivery_partner_id);

-- 9. Enable RLS on delivery_documents
ALTER TABLE public.delivery_documents ENABLE ROW LEVEL SECURITY;

-- 10. Create RLS policies for delivery_documents
DROP POLICY IF EXISTS "Allow select own delivery docs" ON public.delivery_documents;
CREATE POLICY "Allow select own delivery docs" ON public.delivery_documents
  FOR SELECT USING (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = delivery_partner_id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin')
  );

DROP POLICY IF EXISTS "Allow insert own delivery docs" ON public.delivery_documents;
CREATE POLICY "Allow insert own delivery docs" ON public.delivery_documents
  FOR INSERT WITH CHECK (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = delivery_partner_id)
  );

DROP POLICY IF EXISTS "Allow update own delivery docs" ON public.delivery_documents;
CREATE POLICY "Allow update own delivery docs" ON public.delivery_documents
  FOR UPDATE USING (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = delivery_partner_id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin')
  ) WITH CHECK (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = delivery_partner_id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin')
  );

DROP POLICY IF EXISTS "Allow delete own delivery docs" ON public.delivery_documents;
CREATE POLICY "Allow delete own delivery docs" ON public.delivery_documents
  FOR DELETE USING (
    auth.uid() = (SELECT auth_user_id FROM public.profiles WHERE id = delivery_partner_id) OR
    auth.uid() IN (SELECT auth_user_id FROM public.profiles WHERE role = 'admin')
  );

-- 11. Setup updated_at trigger for delivery_documents
DROP TRIGGER IF EXISTS handle_updated_at_delivery_documents ON public.delivery_documents;
CREATE TRIGGER handle_updated_at_delivery_documents
  BEFORE UPDATE ON public.delivery_documents
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();


-- 12. Adjust delivery_assignments table columns (safe check)
ALTER TABLE public.delivery_assignments 
  ADD COLUMN IF NOT EXISTS otp_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS otp_locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pickup_time timestamp with time zone,
  ADD COLUMN IF NOT EXISTS drop_time timestamp with time zone,
  ADD COLUMN IF NOT EXISTS distance_travelled double precision,
  ADD COLUMN IF NOT EXISTS duration_seconds integer,
  ADD COLUMN IF NOT EXISTS otp_logs jsonb DEFAULT '[]'::jsonb;

-- 13. Drop old status check constraints from delivery_assignments dynamically
DO $$
DECLARE
    constraint_name text;
BEGIN
    SELECT con.conname INTO constraint_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE rel.relname = 'delivery_assignments' 
      AND con.contype = 'c' 
      AND (con.consrc LIKE '%status%' OR pg_get_constraintdef(con.oid) LIKE '%status%');
      
    IF constraint_name IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.delivery_assignments DROP CONSTRAINT ' || constraint_name;
    END IF;
END $$;

-- 14. Apply expanded logistics status check constraint to delivery_assignments
ALTER TABLE public.delivery_assignments ADD CONSTRAINT delivery_assignments_status_check CHECK (
  status IN (
    'Assigned',
    'TravellingToCustomer',
    'ReachedCustomer',
    'PickupOTPVerified',
    'DeviceCollected',
    'TravellingToTechnician',
    'DeliveredToTechnician',
    'WaitingForRepair',
    'CollectFromTechnician',
    'TravellingToCustomer',
    'ReachedCustomerForDelivery',
    'DeliveryOTPVerified',
    'Delivered',
    'Completed'
  )
);

COMMIT;
