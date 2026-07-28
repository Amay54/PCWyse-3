-- PCWyse Final Enterprise Production Migration
-- File: 20260728000003_production_sprint_schema.sql

-- 1. Ensure profiles account_status and rejection_reason columns
ALTER TABLE IF EXISTS public.profiles 
  ADD COLUMN IF NOT EXISTS account_status text DEFAULT 'Approved',
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS profile_photo_url text;

-- 2. Update technician_profiles for Technician Types and Verification Documents
ALTER TABLE IF EXISTS public.technician_profiles 
  ADD COLUMN IF NOT EXISTS technician_type text DEFAULT 'company',
  ADD COLUMN IF NOT EXISTS aadhaar_url text,
  ADD COLUMN IF NOT EXISTS pan_url text,
  ADD COLUMN IF NOT EXISTS experience_cert_url text,
  ADD COLUMN IF NOT EXISTS profile_photo_url text,
  ADD COLUMN IF NOT EXISTS experience_years integer DEFAULT 3,
  ADD COLUMN IF NOT EXISTS skills text[] DEFAULT ARRAY['Hardware Repair', 'Chip Level Soldering', 'OS Installation'],
  ADD COLUMN IF NOT EXISTS service_area text DEFAULT 'Central Bengaluru',
  ADD COLUMN IF NOT EXISTS bio text DEFAULT 'Certified PCWyse hardware & laptop repair technician.';

-- 3. Update delivery_partner_profiles for Verification Documents and Details
ALTER TABLE IF EXISTS public.delivery_partner_profiles 
  ADD COLUMN IF NOT EXISTS aadhaar_url text,
  ADD COLUMN IF NOT EXISTS driving_licence_url text,
  ADD COLUMN IF NOT EXISTS rc_url text,
  ADD COLUMN IF NOT EXISTS vehicle_photo_url text,
  ADD COLUMN IF NOT EXISTS profile_photo_url text,
  ADD COLUMN IF NOT EXISTS vehicle_type text DEFAULT 'Two-Wheeler / Bike',
  ADD COLUMN IF NOT EXISTS vehicle_number text DEFAULT 'KA-01-EA-1234',
  ADD COLUMN IF NOT EXISTS service_area text DEFAULT 'Central Bengaluru';

-- 4. Update repair_requests for Lab Return Custody OTP
ALTER TABLE IF EXISTS public.repair_requests 
  ADD COLUMN IF NOT EXISTS lab_return_otp text,
  ADD COLUMN IF NOT EXISTS lab_return_otp_verified boolean DEFAULT false;

-- 5. Update payments table for Razorpay and Refund tracking
ALTER TABLE IF EXISTS public.payments 
  ADD COLUMN IF NOT EXISTS razorpay_order_id text,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id text,
  ADD COLUMN IF NOT EXISTS razorpay_signature text,
  ADD COLUMN IF NOT EXISTS refund_status text DEFAULT 'None',
  ADD COLUMN IF NOT EXISTS refund_id text,
  ADD COLUMN IF NOT EXISTS refund_amount numeric DEFAULT 0.00;

-- 6. Create invoices table
CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_id uuid REFERENCES public.repair_requests(id) ON DELETE CASCADE,
  payment_id uuid REFERENCES public.payments(id) ON DELETE SET NULL,
  invoice_number text UNIQUE NOT NULL,
  subtotal numeric NOT NULL,
  discount numeric DEFAULT 0.00,
  gst numeric NOT NULL,
  total numeric NOT NULL,
  pdf_url text,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS on invoices
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read invoices" ON public.invoices FOR SELECT USING (true);
CREATE POLICY "Authenticated write invoices" ON public.invoices FOR ALL USING (auth.role() = 'authenticated');

-- 7. Existing Users Migration Script (Do not lock existing active users!)
UPDATE public.profiles 
SET account_status = 'Approved' 
WHERE role IN ('technician', 'delivery_partner') AND (account_status IS NULL OR account_status = 'Pending');

UPDATE public.technician_profiles 
SET is_verified = true 
WHERE is_verified IS NULL OR is_verified = false;

UPDATE public.delivery_partner_profiles 
SET is_verified = true 
WHERE is_verified IS NULL OR is_verified = false;
