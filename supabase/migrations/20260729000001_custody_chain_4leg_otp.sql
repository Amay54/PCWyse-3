-- =======================================================================
-- MIGRATION: 20260729000001_custody_chain_4leg_otp.sql
-- Description: Complete 4-Leg Custody Chain OTP Schema (Lab Receive & Lab Return OTPs)
-- =======================================================================

-- 1. Extend repair_requests for Lab Receive & Lab Return OTP tracking
ALTER TABLE IF EXISTS public.repair_requests
  ADD COLUMN IF NOT EXISTS lab_receive_otp TEXT,
  ADD COLUMN IF NOT EXISTS lab_receive_otp_hash TEXT,
  ADD COLUMN IF NOT EXISTS lab_receive_otp_verified BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS lab_receive_generated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_receive_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_receive_attempt_count INT DEFAULT 0,
  
  ADD COLUMN IF NOT EXISTS lab_return_otp TEXT,
  ADD COLUMN IF NOT EXISTS lab_return_otp_hash TEXT,
  ADD COLUMN IF NOT EXISTS lab_return_otp_verified BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS lab_return_generated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_return_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_return_attempt_count INT DEFAULT 0;

-- 2. Extend delivery_assignments for Lab Receive & Lab Return OTP tracking
ALTER TABLE IF EXISTS public.delivery_assignments
  ADD COLUMN IF NOT EXISTS lab_receive_otp TEXT,
  ADD COLUMN IF NOT EXISTS lab_receive_otp_hash TEXT,
  ADD COLUMN IF NOT EXISTS lab_receive_otp_verified BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS lab_receive_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_receive_generated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_receive_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_receive_attempt_count INT DEFAULT 0,

  ADD COLUMN IF NOT EXISTS lab_return_otp TEXT,
  ADD COLUMN IF NOT EXISTS lab_return_otp_hash TEXT,
  ADD COLUMN IF NOT EXISTS lab_return_otp_verified BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS lab_return_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_return_generated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_return_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lab_return_attempt_count INT DEFAULT 0;

-- 3. RLS update policies for delivery partners and technicians on repair_requests and delivery_assignments
DROP POLICY IF EXISTS "Allow delivery partners and technicians to update OTP columns on repair_requests" ON public.repair_requests;
CREATE POLICY "Allow delivery partners and technicians to update OTP columns on repair_requests"
  ON public.repair_requests FOR UPDATE
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow delivery partners and technicians to update OTP columns on delivery_assignments" ON public.delivery_assignments;
CREATE POLICY "Allow delivery partners and technicians to update OTP columns on delivery_assignments"
  ON public.delivery_assignments FOR UPDATE
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');
