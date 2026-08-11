-- Migration 20260811000001: Add Freelance Arrival & Completion OTP columns to repair_requests

ALTER TABLE public.repair_requests
  ADD COLUMN IF NOT EXISTS freelance_arrival_otp text,
  ADD COLUMN IF NOT EXISTS freelance_arrival_otp_hash text,
  ADD COLUMN IF NOT EXISTS freelance_arrival_otp_verified boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS freelance_arrival_generated_at timestamptz,
  ADD COLUMN IF NOT EXISTS freelance_arrival_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS freelance_arrival_attempt_count integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS freelance_completion_otp text,
  ADD COLUMN IF NOT EXISTS freelance_completion_otp_hash text,
  ADD COLUMN IF NOT EXISTS freelance_completion_otp_verified boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS freelance_completion_generated_at timestamptz,
  ADD COLUMN IF NOT EXISTS freelance_completion_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS freelance_completion_attempt_count integer DEFAULT 0;
