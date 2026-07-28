-- =======================================================================
-- MIGRATION: 20260728000001_device_catalog_and_4leg_otp.sql
-- Description: Dynamic Device Catalog, 4-Leg Custody OTP Engine, and Razorpay Payments Schema
-- =======================================================================

-- 1. Create device_types table
CREATE TABLE IF NOT EXISTS public.device_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    icon TEXT DEFAULT 'Laptop',
    display_order INT DEFAULT 0,
    is_enabled BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- RLS Policies for device_types
ALTER TABLE public.device_types ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to device_types" ON public.device_types;
CREATE POLICY "Allow public read access to device_types" 
    ON public.device_types FOR SELECT 
    USING (true);

DROP POLICY IF EXISTS "Allow admin full access to device_types" ON public.device_types;
CREATE POLICY "Allow admin full access to device_types" 
    ON public.device_types FOR ALL 
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );

-- Seed initial device types (Laptop enabled, rest disabled)
INSERT INTO public.device_types (name, code, icon, display_order, is_enabled) VALUES
    ('Laptop', 'laptop', 'Laptop', 1, true),
    ('Mobile', 'mobile', 'Smartphone', 2, false),
    ('Tablet', 'tablet', 'Tablet', 3, false),
    ('Desktop', 'desktop', 'Monitor', 4, false),
    ('Printer', 'printer', 'Printer', 5, false),
    ('Television', 'tv', 'Tv', 6, false),
    ('Refrigerator', 'refrigerator', 'Box', 7, false),
    ('Washing Machine', 'washing_machine', 'RotateCw', 8, false),
    ('Air Conditioner', 'air_conditioner', 'Wind', 9, false),
    ('Microwave', 'microwave', 'Zap', 10, false),
    ('Other', 'other', 'HelpCircle', 11, false)
ON CONFLICT (code) DO UPDATE 
SET name = EXCLUDED.name,
    icon = EXCLUDED.icon,
    display_order = EXCLUDED.display_order;

-- 2. Extend delivery_assignments for 4-Leg OTP custody verification
ALTER TABLE public.delivery_assignments 
    ADD COLUMN IF NOT EXISTS lab_receive_otp TEXT,
    ADD COLUMN IF NOT EXISTS lab_receive_otp_verified BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS lab_receive_verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS lab_return_otp TEXT,
    ADD COLUMN IF NOT EXISTS lab_return_otp_verified BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS lab_return_verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS pickup_otp_verified BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS delivery_otp_verified BOOLEAN DEFAULT false;

-- 3. Extend payments table for Razorpay TEST fields
ALTER TABLE public.payments 
    ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
    ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
    ADD COLUMN IF NOT EXISTS razorpay_signature TEXT,
    ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
