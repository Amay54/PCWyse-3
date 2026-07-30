-- =======================================================================
-- MIGRATION: 20260730000002_feature_flags_and_real_ratings.sql
-- Description: Dynamic Feature Flags, Ratings & Reviews Schema
-- =======================================================================

BEGIN;

-- 1. Create feature_flags table
CREATE TABLE IF NOT EXISTS public.feature_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    feature_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    description TEXT,
    category TEXT NOT NULL DEFAULT 'general',
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- RLS Policies for feature_flags
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to feature_flags" ON public.feature_flags;
CREATE POLICY "Allow public read access to feature_flags" 
    ON public.feature_flags FOR SELECT 
    USING (true);

DROP POLICY IF EXISTS "Allow admin full access to feature_flags" ON public.feature_flags;
CREATE POLICY "Allow admin full access to feature_flags" 
    ON public.feature_flags FOR ALL 
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

-- 2. Ensure total_reviews and average_rating exist on technician_profiles
ALTER TABLE public.technician_profiles 
    ADD COLUMN IF NOT EXISTS total_reviews INT NOT NULL DEFAULT 0;

-- 3. Ensure average_rating and total_reviews exist on delivery_partner_profiles
ALTER TABLE public.delivery_partner_profiles 
    ADD COLUMN IF NOT EXISTS average_rating NUMERIC(3,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS total_reviews INT NOT NULL DEFAULT 0;

-- 4. Seed Standard Feature Flags
INSERT INTO public.feature_flags (feature_key, display_name, description, category, is_enabled) VALUES
    ('laptop_booking', 'Laptop Repair Booking', 'Allows customers to book laptop repair requests.', 'booking', true),
    ('mobile_booking', 'Mobile Repair Booking', 'Allows customers to book mobile repair requests.', 'booking', true),
    ('tablet_booking', 'Tablet Repair Booking', 'Allows customers to book tablet repair requests.', 'booking', true),
    ('tv_repair', 'TV Repair Service', 'Television repair and diagnosis service.', 'repairs', false),
    ('ac_repair', 'AC Repair Service', 'Air conditioner servicing and repair.', 'repairs', false),
    ('refrigerator_repair', 'Refrigerator Repair', 'Refrigerator and fridge repair service.', 'repairs', false),
    ('washing_machine_repair', 'Washing Machine Repair', 'Washing machine repair service.', 'repairs', false),
    ('microwave_repair', 'Microwave Repair', 'Microwave oven repair service.', 'repairs', false),
    ('camera_repair', 'Camera Repair Service', 'DSLR and digital camera repairs.', 'repairs', false),
    ('printer_repair', 'Printer Repair Service', 'Laser & inkjet printer repair service.', 'repairs', false),
    ('gaming_console_repair', 'Gaming Console Repair', 'PlayStation, Xbox, and Nintendo repair.', 'repairs', false),
    ('smart_watch_repair', 'Smart Watch Repair', 'Smartwatch & wearable device repairs.', 'repairs', false),
    ('coming_soon_cards', 'Coming Soon Cards', 'Renders coming soon badges on unreleased features.', 'ui', true),
    ('offers_section', 'Offers & Discounts Section', 'Promotional banners and discount coupons.', 'growth', true),
    ('blog_section', 'Tech Knowledge & Blogs', 'Educational articles and troubleshooting guides.', 'growth', true),
    ('referral_program', 'Referral Program', 'Customer invite and reward referral system.', 'growth', false),
    ('insurance', 'Device Protection Insurance', 'Accidental protection plan for repaired devices.', 'growth', false),
    ('video_consultation', 'Remote Video Consultation', 'Live video diagnosis session with technician.', 'services', true),
    ('ai_diagnosis', 'AI Smart Diagnostics', 'Automated AI device issue troubleshooter.', 'services', false)
ON CONFLICT (feature_key) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    updated_at = now();

COMMIT;
