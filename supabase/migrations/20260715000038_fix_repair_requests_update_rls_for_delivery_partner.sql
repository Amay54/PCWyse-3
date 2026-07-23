-- Migration 38: Fix repair_requests UPDATE RLS for delivery partners
--
-- ROOT CAUSE:
--   The initial schema UPDATE policy (migration 1) checks:
--     auth.uid() IN (SELECT auth_user_id FROM profiles WHERE id = delivery_partner_id)
--
--   But profiles.auth_user_id may not equal profiles.id for all rows,
--   and the policy also only allows update when delivery_partner_id IS ALREADY SET.
--
--   When a courier claims a job, delivery_partner_id IS NULL at the time of
--   the atomic lock update. The fallback clause at line 411:
--     (delivery_partner_id IS NULL AND auth.uid() IN (SELECT auth_user_id FROM profiles WHERE role='delivery_partner'))
--   uses auth_user_id, but Supabase Auth JWT uses auth.uid() = profiles.id directly.
--
-- FIX:
--   Replace the UPDATE policy with one that uses auth.uid() directly
--   (matching how every other modern policy in this codebase is written).

BEGIN;

-- Drop the old UPDATE policy from initial schema
DROP POLICY IF EXISTS "Allow update requests by assigned participants or candidates" ON public.repair_requests;

-- New UPDATE policy using auth.uid() directly (no auth_user_id indirection)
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
    -- Any approved delivery partner claiming an unassigned repair
    (
      delivery_partner_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'delivery_partner'
          AND p.account_status = 'Active'
      )
    )
    OR
    -- Any approved technician claiming an unassigned repair
    (
      technician_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'technician'
          AND p.account_status = 'Active'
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

NOTIFY pgrst, 'reload schema';

COMMIT;
