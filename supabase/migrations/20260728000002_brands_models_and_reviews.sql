-- =======================================================================
-- MIGRATION: 20260728000002_brands_models_and_reviews.sql
-- Description: Dynamic Device Brands, Device Models, and Rating System Schema
-- =======================================================================

-- 1. Create device_brands table
CREATE TABLE IF NOT EXISTS public.device_brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_type_id UUID NOT NULL REFERENCES public.device_types(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (device_type_id, code)
);

-- RLS Policies for device_brands
ALTER TABLE public.device_brands ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to device_brands" ON public.device_brands;
CREATE POLICY "Allow public read access to device_brands" 
    ON public.device_brands FOR SELECT 
    USING (true);

DROP POLICY IF EXISTS "Allow admin full access to device_brands" ON public.device_brands;
CREATE POLICY "Allow admin full access to device_brands" 
    ON public.device_brands FOR ALL 
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

-- 2. Create device_models table
CREATE TABLE IF NOT EXISTS public.device_models (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID NOT NULL REFERENCES public.device_brands(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (brand_id, code)
);

-- RLS Policies for device_models
ALTER TABLE public.device_models ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to device_models" ON public.device_models;
CREATE POLICY "Allow public read access to device_models" 
    ON public.device_models FOR SELECT 
    USING (true);

DROP POLICY IF EXISTS "Allow admin full access to device_models" ON public.device_models;
CREATE POLICY "Allow admin full access to device_models" 
    ON public.device_models FOR ALL 
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

-- 3. Create technician_reviews table
CREATE TABLE IF NOT EXISTS public.technician_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repair_id UUID NOT NULL UNIQUE REFERENCES public.repair_requests(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    technician_id UUID NOT NULL,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    review TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS Policies for technician_reviews
ALTER TABLE public.technician_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to technician_reviews" ON public.technician_reviews;
CREATE POLICY "Allow public read access to technician_reviews" 
    ON public.technician_reviews FOR SELECT 
    USING (true);

DROP POLICY IF EXISTS "Allow authenticated customers to insert technician_reviews" ON public.technician_reviews;
CREATE POLICY "Allow authenticated customers to insert technician_reviews" 
    ON public.technician_reviews FOR INSERT 
    WITH CHECK (auth.uid() = customer_id);

-- 4. Create delivery_partner_reviews table
CREATE TABLE IF NOT EXISTS public.delivery_partner_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repair_id UUID NOT NULL UNIQUE REFERENCES public.repair_requests(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    delivery_partner_id UUID NOT NULL,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    review TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS Policies for delivery_partner_reviews
ALTER TABLE public.delivery_partner_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to delivery_partner_reviews" ON public.delivery_partner_reviews;
CREATE POLICY "Allow public read access to delivery_partner_reviews" 
    ON public.delivery_partner_reviews FOR SELECT 
    USING (true);

DROP POLICY IF EXISTS "Allow authenticated customers to insert delivery_partner_reviews" ON public.delivery_partner_reviews;
CREATE POLICY "Allow authenticated customers to insert delivery_partner_reviews" 
    ON public.delivery_partner_reviews FOR INSERT 
    WITH CHECK (auth.uid() = customer_id);

-- 5. Seed Initial Brands for Laptop
DO $$
DECLARE
    laptop_id UUID;
    mobile_id UUID;
    tv_id UUID;
    fridge_id UUID;
    wm_id UUID;
    ac_id UUID;
    printer_id UUID;
    tablet_id UUID;
    desktop_id UUID;
    brand_dell UUID;
    brand_apple UUID;
    brand_hp UUID;
    brand_samsung UUID;
BEGIN
    SELECT id INTO laptop_id FROM public.device_types WHERE code = 'laptop' LIMIT 1;
    SELECT id INTO mobile_id FROM public.device_types WHERE code = 'mobile' LIMIT 1;
    SELECT id INTO tv_id FROM public.device_types WHERE code = 'tv' LIMIT 1;
    SELECT id INTO fridge_id FROM public.device_types WHERE code = 'refrigerator' LIMIT 1;
    SELECT id INTO wm_id FROM public.device_types WHERE code = 'washing_machine' LIMIT 1;
    SELECT id INTO ac_id FROM public.device_types WHERE code = 'air_conditioner' LIMIT 1;
    SELECT id INTO printer_id FROM public.device_types WHERE code = 'printer' LIMIT 1;
    SELECT id INTO tablet_id FROM public.device_types WHERE code = 'tablet' LIMIT 1;
    SELECT id INTO desktop_id FROM public.device_types WHERE code = 'desktop' LIMIT 1;

    -- Seed Laptop Brands
    IF laptop_id IS NOT NULL THEN
        INSERT INTO public.device_brands (device_type_id, name, code, display_order) VALUES
            (laptop_id, 'Dell', 'dell', 1),
            (laptop_id, 'HP', 'hp', 2),
            (laptop_id, 'Lenovo', 'lenovo', 3),
            (laptop_id, 'ASUS', 'asus', 4),
            (laptop_id, 'Acer', 'acer', 5),
            (laptop_id, 'Apple', 'apple', 6),
            (laptop_id, 'MSI', 'msi', 7),
            (laptop_id, 'Samsung', 'samsung', 8)
        ON CONFLICT (device_type_id, code) DO NOTHING;
    END IF;

    -- Seed Mobile Brands
    IF mobile_id IS NOT NULL THEN
        INSERT INTO public.device_brands (device_type_id, name, code, display_order) VALUES
            (mobile_id, 'Apple', 'apple', 1),
            (mobile_id, 'Samsung', 'samsung', 2),
            (mobile_id, 'OnePlus', 'oneplus', 3),
            (mobile_id, 'Xiaomi', 'xiaomi', 4),
            (mobile_id, 'Vivo', 'vivo', 5),
            (mobile_id, 'Oppo', 'oppo', 6),
            (mobile_id, 'Realme', 'realme', 7),
            (mobile_id, 'Google', 'google', 8),
            (mobile_id, 'Motorola', 'motorola', 9),
            (mobile_id, 'Nothing', 'nothing', 10)
        ON CONFLICT (device_type_id, code) DO NOTHING;
    END IF;

    -- Seed TV Brands
    IF tv_id IS NOT NULL THEN
        INSERT INTO public.device_brands (device_type_id, name, code, display_order) VALUES
            (tv_id, 'Sony', 'sony', 1),
            (tv_id, 'LG', 'lg', 2),
            (tv_id, 'Samsung', 'samsung', 3),
            (tv_id, 'Panasonic', 'panasonic', 4),
            (tv_id, 'TCL', 'tcl', 5),
            (tv_id, 'Xiaomi', 'xiaomi', 6),
            (tv_id, 'Vu', 'vu', 7),
            (tv_id, 'OnePlus', 'oneplus', 8)
        ON CONFLICT (device_type_id, code) DO NOTHING;
    END IF;

    -- Seed Refrigerator Brands
    IF fridge_id IS NOT NULL THEN
        INSERT INTO public.device_brands (device_type_id, name, code, display_order) VALUES
            (fridge_id, 'LG', 'lg', 1),
            (fridge_id, 'Samsung', 'samsung', 2),
            (fridge_id, 'Whirlpool', 'whirlpool', 3),
            (fridge_id, 'Haier', 'haier', 4),
            (fridge_id, 'Godrej', 'godrej', 5)
        ON CONFLICT (device_type_id, code) DO NOTHING;
    END IF;

    -- Seed Washing Machine Brands
    IF wm_id IS NOT NULL THEN
        INSERT INTO public.device_brands (device_type_id, name, code, display_order) VALUES
            (wm_id, 'LG', 'lg', 1),
            (wm_id, 'Samsung', 'samsung', 2),
            (wm_id, 'IFB', 'ifb', 3),
            (wm_id, 'Bosch', 'bosch', 4),
            (wm_id, 'Whirlpool', 'whirlpool', 5)
        ON CONFLICT (device_type_id, code) DO NOTHING;
    END IF;

    -- Seed Air Conditioner Brands
    IF ac_id IS NOT NULL THEN
        INSERT INTO public.device_brands (device_type_id, name, code, display_order) VALUES
            (ac_id, 'Daikin', 'daikin', 1),
            (ac_id, 'Voltas', 'voltas', 2),
            (ac_id, 'LG', 'lg', 3),
            (ac_id, 'Hitachi', 'hitachi', 4),
            (ac_id, 'Blue Star', 'blue_star', 5)
        ON CONFLICT (device_type_id, code) DO NOTHING;
    END IF;

    -- Seed Printer Brands
    IF printer_id IS NOT NULL THEN
        INSERT INTO public.device_brands (device_type_id, name, code, display_order) VALUES
            (printer_id, 'HP', 'hp', 1),
            (printer_id, 'Canon', 'canon', 2),
            (printer_id, 'Epson', 'epson', 3),
            (printer_id, 'Brother', 'brother', 4)
        ON CONFLICT (device_type_id, code) DO NOTHING;
    END IF;

    -- Seed Sample Laptop Models (Dell, Apple, HP)
    IF laptop_id IS NOT NULL THEN
        SELECT id INTO brand_dell FROM public.device_brands WHERE device_type_id = laptop_id AND code = 'dell' LIMIT 1;
        SELECT id INTO brand_apple FROM public.device_brands WHERE device_type_id = laptop_id AND code = 'apple' LIMIT 1;
        SELECT id INTO brand_hp FROM public.device_brands WHERE device_type_id = laptop_id AND code = 'hp' LIMIT 1;

        IF brand_dell IS NOT NULL THEN
            INSERT INTO public.device_models (brand_id, name, code, display_order) VALUES
                (brand_dell, 'XPS 15 (9530)', 'xps_15', 1),
                (brand_dell, 'Latitude 5420', 'latitude_5420', 2),
                (brand_dell, 'Inspiron 15 3520', 'inspiron_15', 3),
                (brand_dell, 'Alienware m16', 'alienware_m16', 4)
            ON CONFLICT (brand_id, code) DO NOTHING;
        END IF;

        IF brand_apple IS NOT NULL THEN
            INSERT INTO public.device_models (brand_id, name, code, display_order) VALUES
                (brand_apple, 'MacBook Pro 14" M3', 'mbp_14_m3', 1),
                (brand_apple, 'MacBook Air 13" M2', 'mba_13_m2', 2),
                (brand_apple, 'MacBook Pro 16" M2 Max', 'mbp_16_m2', 3)
            ON CONFLICT (brand_id, code) DO NOTHING;
        END IF;

        IF brand_hp IS NOT NULL THEN
            INSERT INTO public.device_models (brand_id, name, code, display_order) VALUES
                (brand_hp, 'Pavilion 15', 'pavilion_15', 1),
                (brand_hp, 'Spectre x360', 'spectre_x360', 2),
                (brand_hp, 'Envy 13', 'envy_13', 3)
            ON CONFLICT (brand_id, code) DO NOTHING;
        END IF;
    END IF;
END $$;
