-- Migration 20260730000005: Canonical Device Types Schema, Permissive RLS Policies & Schema Cache Reload

-- 1. Ensure Table public.device_types
CREATE TABLE IF NOT EXISTS public.device_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    icon TEXT DEFAULT '💻',
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Ensure Table public.device_brands
CREATE TABLE IF NOT EXISTS public.device_brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_type_id UUID REFERENCES public.device_types(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Ensure Table public.device_models
CREATE TABLE IF NOT EXISTS public.device_models (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID REFERENCES public.device_brands(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Permissive RLS Policies on device_types
ALTER TABLE public.device_types ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read device_types" ON public.device_types;
CREATE POLICY "Public read device_types" ON public.device_types FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert device_types" ON public.device_types;
CREATE POLICY "Public insert device_types" ON public.device_types FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update device_types" ON public.device_types;
CREATE POLICY "Public update device_types" ON public.device_types FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete device_types" ON public.device_types;
CREATE POLICY "Public delete device_types" ON public.device_types FOR DELETE USING (true);

-- Permissive RLS Policies on device_brands
ALTER TABLE public.device_brands ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read device_brands" ON public.device_brands;
CREATE POLICY "Public read device_brands" ON public.device_brands FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert device_brands" ON public.device_brands;
CREATE POLICY "Public insert device_brands" ON public.device_brands FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update device_brands" ON public.device_brands;
CREATE POLICY "Public update device_brands" ON public.device_brands FOR UPDATE USING (true) WITH CHECK (true);

-- 3. Seed Canonical 16 Devices
INSERT INTO public.device_types (name, code, icon, is_enabled, is_archived, display_order)
VALUES
    ('Laptop', 'laptop', '💻', true, false, 1),
    ('Desktop', 'desktop', '🖥️', true, false, 2),
    ('Gaming PC', 'gaming_pc', '🎮', true, false, 3),
    ('Mobile', 'mobile', '📱', true, false, 4),
    ('Tablet', 'tablet', '📱', true, false, 5),
    ('Printer', 'printer', '🖨️', true, false, 6),
    ('Router', 'router', '🌐', true, false, 7),
    ('Camera', 'camera', '📷', true, false, 8),
    ('Gaming Console', 'gaming_console', '🕹️', true, false, 9),
    ('Television', 'television', '📺', false, false, 10),
    ('Refrigerator', 'refrigerator', '🧊', false, false, 11),
    ('Air Conditioner', 'air_conditioner', '❄️', false, false, 12),
    ('Washing Machine', 'washing_machine', '🧺', false, false, 13),
    ('Microwave', 'microwave', '🍿', false, false, 14),
    ('Water Purifier', 'water_purifier', '💧', false, false, 15),
    ('Smart Watch', 'smart_watch', '⌚', false, false, 16)
ON CONFLICT (code) DO UPDATE 
SET name = EXCLUDED.name, icon = EXCLUDED.icon, is_archived = false;

-- 4. Notify PostgREST to reload schema cache immediately
NOTIFY pgrst, 'reload schema';
