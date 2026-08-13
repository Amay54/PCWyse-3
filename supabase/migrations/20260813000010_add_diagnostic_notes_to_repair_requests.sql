-- Migration: 20260813000010_add_diagnostic_notes_to_repair_requests.sql
-- Description: Adds diagnostic_notes, part_cost, labor_cost, and lifecycle timestamps to repair_requests

BEGIN;

ALTER TABLE public.repair_requests
  ADD COLUMN IF NOT EXISTS diagnostic_notes TEXT,
  ADD COLUMN IF NOT EXISTS part_cost NUMERIC(10,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS labor_cost NUMERIC(10,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS diagnostic_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS repair_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS repair_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS service_completed_at TIMESTAMPTZ;

NOTIFY pgrst, 'reload schema';

COMMIT;
