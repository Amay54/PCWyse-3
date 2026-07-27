BEGIN;

-- 1. Ensure pickup_otp and delivery_otp columns exist on repair_requests as well as delivery_assignments
ALTER TABLE public.repair_requests
  ADD COLUMN IF NOT EXISTS pickup_otp text,
  ADD COLUMN IF NOT EXISTS delivery_otp text;

-- 2. FIX NOTIFICATIONS INSERT POLICY FOR DELIVERY PARTNERS & TECHNICIANS
DROP POLICY IF EXISTS "Allow admin create notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow delivery and tech create notifications" ON public.notifications;

CREATE POLICY "Allow create notifications" ON public.notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (
    -- User sending to self
    auth.uid() = user_id
    OR
    -- Admin creating notification for anyone
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
    OR
    -- Delivery partner or technician creating system notifications for customers
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('delivery_partner', 'technician')
    )
  );

-- 3. FIX REPAIR REQUESTS UPDATE POLICY FOR COURIERS
DROP POLICY IF EXISTS "repair_requests_update_by_participants" ON public.repair_requests;

CREATE POLICY "repair_requests_update_by_participants"
  ON public.repair_requests FOR UPDATE
  TO authenticated, service_role
  USING (
    -- Customer who owns the repair
    customer_id = auth.uid()
    OR
    -- Assigned technician
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      WHERE tp.id = public.repair_requests.technician_id
        AND tp.profile_id = auth.uid()
    )
    OR
    -- Assigned delivery partner (already locked in)
    delivery_partner_id = auth.uid()
    OR
    -- Any delivery partner claiming an unassigned repair
    (
      delivery_partner_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'delivery_partner'
          AND LOWER(p.account_status) IN ('active', 'approved', 'pending')
      )
    )
    OR
    -- Any technician claiming an unassigned repair
    (
      technician_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'technician'
          AND LOWER(p.account_status) IN ('active', 'approved', 'pending')
      )
    )
    OR
    -- Admin
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (true);

-- 4. FIX DELIVERY ASSIGNMENTS INSERT & UPDATE POLICIES
DROP POLICY IF EXISTS "Allow authenticated to insert delivery_assignments" ON public.delivery_assignments;
CREATE POLICY "Allow authenticated to insert delivery_assignments"
  ON public.delivery_assignments FOR INSERT
  TO authenticated, service_role
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delivery partners to view and update own delivery_assignments" ON public.delivery_assignments;
CREATE POLICY "Allow delivery partners to view and update own delivery_assignments"
  ON public.delivery_assignments FOR ALL
  TO authenticated, service_role
  USING (
    delivery_partner_id = auth.uid()
    OR
    EXISTS (
      SELECT 1 FROM public.repair_requests rr
      WHERE rr.id = public.delivery_assignments.repair_request_id
        AND (rr.customer_id = auth.uid() OR rr.delivery_partner_id = auth.uid())
    )
    OR
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

NOTIFY pgrst, 'reload schema';

COMMIT;
