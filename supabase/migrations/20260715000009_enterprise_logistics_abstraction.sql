-- Final Database Schema Migration for Phase 3 — Enterprise Logistics Provider Abstraction
-- Safe, idempotent, and configures provider-aware columns, RLS subquery fixes, and provider registry.

BEGIN;

-- 1. Create logistics_providers table
CREATE TABLE IF NOT EXISTS public.logistics_providers (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider_key text UNIQUE NOT NULL,
  provider_name text NOT NULL,
  provider_type text NOT NULL CHECK (provider_type IN ('internal', '3pl')),
  is_enabled boolean NOT NULL DEFAULT true,
  priority integer NOT NULL DEFAULT 1,
  supports_tracking boolean NOT NULL DEFAULT true,
  supports_cod boolean NOT NULL DEFAULT false,
  supports_reverse_pickup boolean NOT NULL DEFAULT false,
  supports_insurance boolean NOT NULL DEFAULT false,
  api_enabled boolean NOT NULL DEFAULT false,
  configuration_json jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Populate logistics_providers with default entries
INSERT INTO public.logistics_providers (provider_key, provider_name, provider_type, is_enabled, priority, supports_tracking, supports_cod, supports_reverse_pickup, supports_insurance, api_enabled)
VALUES
  ('internal', 'PCWyse Internal Delivery', 'internal', true, 1, true, true, true, true, false),
  ('shiprocket', 'Shiprocket Express', '3pl', false, 2, true, true, true, true, false),
  ('porter', 'Porter Logistics', '3pl', false, 3, true, true, false, false, false),
  ('borzo', 'Borzo Courier', '3pl', false, 4, true, false, false, false, false),
  ('shadowfax', 'Shadowfax Logistics', '3pl', false, 5, true, true, true, false, false),
  ('delhivery', 'Delhivery Cargo', '3pl', false, 6, true, true, true, true, false),
  ('bluedart', 'Blue Dart Express', '3pl', false, 7, true, true, true, true, false),
  ('dtdc', 'DTDC Courier', '3pl', false, 8, true, true, true, true, false)
ON CONFLICT (provider_key) DO UPDATE SET
  provider_name = EXCLUDED.provider_name,
  provider_type = EXCLUDED.provider_type,
  is_enabled = EXCLUDED.is_enabled,
  priority = EXCLUDED.priority;

-- 3. Enable RLS on logistics_providers
ALTER TABLE public.logistics_providers ENABLE ROW LEVEL SECURITY;

-- 4. Create RLS policies for logistics_providers
DROP POLICY IF EXISTS "Allow select logistics_providers for all authenticated" ON public.logistics_providers;
CREATE POLICY "Allow select logistics_providers for all authenticated" ON public.logistics_providers
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Allow admin modify logistics_providers" ON public.logistics_providers;
CREATE POLICY "Allow admin modify logistics_providers" ON public.logistics_providers
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

-- 5. Alter delivery_assignments table to make delivery_partner_id nullable and add provider meta columns
ALTER TABLE public.delivery_assignments ALTER COLUMN delivery_partner_id DROP NOT NULL;

ALTER TABLE public.delivery_assignments
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'internal',
  ADD COLUMN IF NOT EXISTS provider_reference text,
  ADD COLUMN IF NOT EXISTS provider_tracking_id text,
  ADD COLUMN IF NOT EXISTS provider_order_id text,
  ADD COLUMN IF NOT EXISTS tracking_url text,
  ADD COLUMN IF NOT EXISTS provider_response jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS pickup_eta timestamp with time zone,
  ADD COLUMN IF NOT EXISTS delivery_eta timestamp with time zone,
  ADD COLUMN IF NOT EXISTS shipping_cost numeric(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS provider_fee numeric(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS insurance_fee numeric(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS platform_margin numeric(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS customer_charge numeric(10,2) NOT NULL DEFAULT 0.00;

-- 6. Recreate RLS policies on delivery_partner_profiles using EXISTS to resolve scalar subquery errors
DROP POLICY IF EXISTS "Allow select delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow select delivery partner profiles" ON public.delivery_partner_profiles
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_profiles.id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Allow insert delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow insert delivery partner profiles" ON public.delivery_partner_profiles
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = id
        AND p.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Allow update delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow update delivery partner profiles" ON public.delivery_partner_profiles
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Allow delete delivery partner profiles" ON public.delivery_partner_profiles;
CREATE POLICY "Allow delete delivery partner profiles" ON public.delivery_partner_profiles
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );


-- 7. Recreate RLS policies on delivery_documents using EXISTS to resolve scalar subquery errors
DROP POLICY IF EXISTS "Allow select own delivery docs" ON public.delivery_documents;
CREATE POLICY "Allow select own delivery docs" ON public.delivery_documents
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Allow insert own delivery docs" ON public.delivery_documents;
CREATE POLICY "Allow insert own delivery docs" ON public.delivery_documents
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_id
        AND p.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Allow update own delivery docs" ON public.delivery_documents;
CREATE POLICY "Allow update own delivery docs" ON public.delivery_documents
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Allow delete own delivery docs" ON public.delivery_documents;
CREATE POLICY "Allow delete own delivery docs" ON public.delivery_documents
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = delivery_partner_id
        AND p.auth_user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.auth_user_id = auth.uid()
        AND p.role = 'admin'
    )
  );

COMMIT;
