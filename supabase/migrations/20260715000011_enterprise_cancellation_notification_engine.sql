-- Migration 20260715000011_enterprise_cancellation_notification_engine.sql

-- 1. Add cancellation and refund columns to repair_requests
ALTER TABLE public.repair_requests
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS cancellation_role text CHECK (cancellation_role IN ('Customer', 'Technician', 'Courier', 'Admin')),
  ADD COLUMN IF NOT EXISTS cancellation_status text CHECK (cancellation_status IN ('PendingAdminApproval', 'Approved', 'Rejected')),
  ADD COLUMN IF NOT EXISTS cancellation_requested_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS cancellation_processed_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS cancellation_fee numeric(10, 2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS refund_status text CHECK (refund_status IN ('Refund Pending', 'Refund Processing', 'Refund Completed', 'Refund Failed')),
  ADD COLUMN IF NOT EXISTS refunded_amount numeric(10, 2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS refund_reason text,
  ADD COLUMN IF NOT EXISTS refund_reference text,
  ADD COLUMN IF NOT EXISTS refund_gateway_response jsonb DEFAULT '{}'::jsonb;

-- 2. Extend notifications table
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS recipient_role text CHECK (recipient_role IN ('Customer', 'Technician', 'Courier', 'Admin')),
  ADD COLUMN IF NOT EXISTS repair_id uuid REFERENCES public.repair_requests(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS priority text DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High')),
  ADD COLUMN IF NOT EXISTS metadata jsonb DEFAULT '{}'::jsonb;

-- 3. Configure Supabase Realtime safely
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;

do $$
begin
  begin
    alter publication supabase_realtime add table public.repair_requests;
  exception when duplicate_object then
    -- already exists
  end;
  
  begin
    alter publication supabase_realtime add table public.technician_offers;
  exception when duplicate_object then
    -- already exists
  end;

  begin
    alter publication supabase_realtime add table public.delivery_offers;
  exception when duplicate_object then
    -- already exists
  end;

  begin
    alter publication supabase_realtime add table public.delivery_tracking;
  exception when duplicate_object then
    -- already exists
  end;

  begin
    alter publication supabase_realtime add table public.notifications;
  exception when duplicate_object then
    -- already exists
  end;
end $$;
