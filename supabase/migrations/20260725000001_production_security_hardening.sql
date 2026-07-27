-- Migration: 20260725000001_production_security_hardening.sql
-- Description: Comprehensive RLS Policy Hardening, activity_logs fix, and OTP Rate Limiting.

BEGIN;

-- =========================================================
-- 1. FIX ACTIVITY_LOGS RLS VULNERABILITY (CRIT-01)
-- =========================================================
ALTER TABLE IF EXISTS activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read on activity_logs" ON activity_logs;
DROP POLICY IF EXISTS "Allow admin select on activity_logs" ON activity_logs;
DROP POLICY IF EXISTS "Allow admin insert on activity_logs" ON activity_logs;

-- Strict Admin-only SELECT policy
CREATE POLICY "Allow admin select on activity_logs"
  ON activity_logs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Allow authenticated users & triggers to insert their own logs
CREATE POLICY "Allow authenticated insert on activity_logs"
  ON activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );


-- =========================================================
-- 2. HARDEN NOTIFICATIONS RLS POLICIES
-- =========================================================
ALTER TABLE IF EXISTS notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own notifications" ON notifications;
DROP POLICY IF EXISTS "Users can update own notifications" ON notifications;
DROP POLICY IF EXISTS "Admin full access on notifications" ON notifications;

CREATE POLICY "Users can read own notifications"
  ON notifications FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Users can update own notifications"
  ON notifications FOR UPDATE
  TO authenticated
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    );

CREATE POLICY "Allow authenticated insert notifications"
  ON notifications FOR INSERT
  TO authenticated
  WITH CHECK (true);


-- =========================================================
-- 3. HARDEN SUPPORT TICKETS RLS POLICIES
-- =========================================================
ALTER TABLE IF EXISTS support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own or assigned tickets" ON support_tickets;
DROP POLICY IF EXISTS "Users insert tickets" ON support_tickets;
DROP POLICY IF EXISTS "Admin update tickets" ON support_tickets;

CREATE POLICY "Users read own or assigned tickets"
  ON support_tickets FOR SELECT
  TO authenticated
  USING (
    customer_id = auth.uid() OR
    assigned_admin_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Users insert tickets"
  ON support_tickets FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Admin update tickets"
  ON support_tickets FOR UPDATE
  TO authenticated
  USING (
    customer_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
  );


-- =========================================================
-- 4. HARDEN PAYMENTS & TRANSACTIONS RLS POLICIES
-- =========================================================
ALTER TABLE IF EXISTS payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow party read payments" ON payments;
DROP POLICY IF EXISTS "Admin full payments" ON payments;

CREATE POLICY "Allow party read payments"
  ON payments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM repair_requests r
      WHERE r.id = payments.repair_request_id
      AND (
        r.customer_id = auth.uid() OR
        r.technician_id = auth.uid() OR
        r.delivery_partner_id = auth.uid()
      )
    ) OR
    EXISTS (
      SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admin full insert payments"
  ON payments FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admin full update payments"
  ON payments FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
  );


-- =========================================================
-- 5. OTP RATE LIMITING DATABASE FUNCTION (MILESTONE 3)
-- =========================================================
CREATE OR REPLACE FUNCTION check_otp_rate_limit(
  p_repair_id UUID,
  p_user_id UUID,
  p_max_requests INT DEFAULT 5,
  p_window_hours INT DEFAULT 1
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_count INT;
BEGIN
  -- Count OTP generation/resend audit logs for this repair in the last window_hours
  SELECT COUNT(*) INTO v_count
  FROM activity_logs
  WHERE (activity->>'action' = 'generate_pickup_otp' OR activity->>'action' = 'resend_otp')
  AND (activity->'metadata'->>'repair_id')::UUID = p_repair_id
  AND created_at > NOW() - (p_window_hours || ' hours')::INTERVAL;

  IF v_count >= p_max_requests THEN
    RAISE EXCEPTION 'OTP rate limit exceeded. Maximum % requests allowed per hour for repair %', p_max_requests, p_repair_id;
    RETURN FALSE;
  END IF;

  RETURN TRUE;
END;
$$;

COMMIT;
