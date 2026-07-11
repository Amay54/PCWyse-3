BEGIN;

-- Create insert RLS policy for notifications table to allow authenticated users to dispatch alerts
DROP POLICY IF EXISTS "Allow authenticated insert notifications" ON public.notifications;

CREATE POLICY "Allow authenticated insert notifications" ON public.notifications 
FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL
);

COMMIT;
