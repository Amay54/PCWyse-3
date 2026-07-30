-- =======================================================================
-- MIGRATION: 20260730000001_dynamic_catalog_and_dropdowns.sql
-- Description: Dynamic Catalog Engine, Archiving, Cascading Rules, and Dropdowns
-- =======================================================================

-- 1. Add is_archived to existing device_types, device_brands, device_models
ALTER TABLE public.device_types ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT false;
ALTER TABLE public.device_brands ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT false;
ALTER TABLE public.device_models ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT false;

-- 2. Create service_categories table
CREATE TABLE IF NOT EXISTS public.service_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    description TEXT,
    icon TEXT DEFAULT '🔧',
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to service_categories" ON public.service_categories;
CREATE POLICY "Allow public read access to service_categories" ON public.service_categories FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow admin full access to service_categories" ON public.service_categories;
CREATE POLICY "Allow admin full access to service_categories" ON public.service_categories FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- Seed default service_categories
INSERT INTO public.service_categories (name, code, description, icon, display_order, is_enabled) VALUES
    ('Hardware Repair', 'hardware_repair', 'Physical component diagnosis, soldering, and hardware replacement', '🛠️', 1, true),
    ('Software & OS', 'software_os', 'OS installation, virus removal, driver updates, and recovery', '💻', 2, true),
    ('Screen & Display', 'screen_display', 'Display replacement, glass touch repair, and backlight fixes', '📱', 3, true),
    ('Battery & Power', 'battery_power', 'Battery replacement, charging port repair, and power IC diagnostics', '⚡', 4, true),
    ('Liquid Damage', 'liquid_damage', 'Ultrasonic cleaning, corrosion removal, and logic board recovery', '💧', 5, true),
    ('General Service', 'general_service', 'General inspection, thermal repasting, and deep cleaning', '🧹', 6, true)
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, icon = EXCLUDED.icon;

-- 3. Create repair_issue_types table
CREATE TABLE IF NOT EXISTS public.repair_issue_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_category_id UUID REFERENCES public.service_categories(id) ON DELETE SET NULL,
    device_type_id UUID REFERENCES public.device_types(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    base_price NUMERIC(10, 2) DEFAULT 0.00,
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (code)
);

ALTER TABLE public.repair_issue_types ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to repair_issue_types" ON public.repair_issue_types;
CREATE POLICY "Allow public read access to repair_issue_types" ON public.repair_issue_types FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow admin full access to repair_issue_types" ON public.repair_issue_types;
CREATE POLICY "Allow admin full access to repair_issue_types" ON public.repair_issue_types FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- Seed default repair_issue_types
INSERT INTO public.repair_issue_types (name, code, base_price, display_order, is_enabled) VALUES
    ('Screen Cracked / Display Glitch', 'screen_cracked', 1499.00, 1, true),
    ('Battery Draining Fast / Dead', 'battery_dead', 999.00, 2, true),
    ('No Power / Won''t Turn On', 'no_power', 1199.00, 3, true),
    ('Water / Liquid Damage', 'liquid_damage_issue', 1999.00, 4, true),
    ('Keyboard / Trackpad Malfunction', 'keyboard_issue', 899.00, 5, true),
    ('Overheating / Fan Noise', 'overheating', 499.00, 6, true),
    ('OS Crash / Blue Screen of Death', 'os_crash', 599.00, 7, true),
    ('Virus / Malware / Slow System', 'virus_malware', 499.00, 8, true),
    ('Charging Port Damaged', 'charging_port', 699.00, 9, true),
    ('Speaker / Microphone Issue', 'audio_issue', 599.00, 10, true),
    ('Other Technical Issue', 'other_issue', 399.00, 11, true)
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, base_price = EXCLUDED.base_price;

-- 4. Create vehicle_types table
CREATE TABLE IF NOT EXISTS public.vehicle_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    icon TEXT DEFAULT '🛵',
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.vehicle_types ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to vehicle_types" ON public.vehicle_types;
CREATE POLICY "Allow public read access to vehicle_types" ON public.vehicle_types FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow admin full access to vehicle_types" ON public.vehicle_types;
CREATE POLICY "Allow admin full access to vehicle_types" ON public.vehicle_types FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- Seed default vehicle_types
INSERT INTO public.vehicle_types (name, code, icon, display_order, is_enabled) VALUES
    ('Two-Wheeler / Bike', 'bike', '🏍️', 1, true),
    ('Scooter / EV', 'scooter', '🛵', 2, true),
    ('Three-Wheeler / Auto', 'auto', '🛺', 3, true),
    ('Four-Wheeler / Van', 'van', '🚐', 4, true),
    ('Bicycle / On Foot', 'foot', '🚲', 5, true)
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, icon = EXCLUDED.icon;

-- 5. Create technician_skills table
CREATE TABLE IF NOT EXISTS public.technician_skills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.technician_skills ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to technician_skills" ON public.technician_skills;
CREATE POLICY "Allow public read access to technician_skills" ON public.technician_skills FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow admin full access to technician_skills" ON public.technician_skills;
CREATE POLICY "Allow admin full access to technician_skills" ON public.technician_skills FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- Seed default technician_skills
INSERT INTO public.technician_skills (name, code, display_order, is_enabled) VALUES
    ('Motherboard Chip-Level Repair', 'chip_level', 1, true),
    ('Screen & Display Replacement', 'screen_replace', 2, true),
    ('Soldering & BGA Reballing', 'soldering_bga', 3, true),
    ('Liquid Damage Recovery', 'liquid_recovery', 4, true),
    ('Data Recovery & Forensics', 'data_recovery', 5, true),
    ('Windows / macOS / Linux OS Repair', 'os_repair', 6, true),
    ('Custom PC Assembly & Liquid Cooling', 'custom_pc', 7, true),
    ('Smartphone Battery & Port Repair', 'phone_repair', 8, true)
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name;
