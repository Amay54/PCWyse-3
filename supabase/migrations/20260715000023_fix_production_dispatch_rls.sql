-- Fix Production Dispatch Engine RLS Policies & Notifications Column (Migration 23)
BEGIN;

-- 1. technician_offers RLS policies
ALTER TABLE public.technician_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated insert technician offers" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow authenticated select technician offers" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow authenticated update technician offers" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow insert technician_offers for authenticated users" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow select technician_offers for assigned tech, customer, or admin" ON public.technician_offers;

CREATE POLICY "Allow authenticated insert technician offers" ON public.technician_offers FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow authenticated select technician offers" ON public.technician_offers FOR SELECT USING (true);
CREATE POLICY "Allow authenticated update technician offers" ON public.technician_offers FOR UPDATE USING (true);

GRANT ALL ON public.technician_offers TO anon, authenticated, service_role;

-- 2. notifications RLS policies & columns
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow authenticated select notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow authenticated update notifications" ON public.notifications;

CREATE POLICY "Allow authenticated insert notifications" ON public.notifications FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow authenticated select notifications" ON public.notifications FOR SELECT USING (true);
CREATE POLICY "Allow authenticated update notifications" ON public.notifications FOR UPDATE USING (true);

GRANT ALL ON public.notifications TO anon, authenticated, service_role;

-- 3. dispatch_queue RLS policies
ALTER TABLE public.dispatch_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated insert dispatch_queue" ON public.dispatch_queue;
DROP POLICY IF EXISTS "Allow authenticated select dispatch_queue" ON public.dispatch_queue;
DROP POLICY IF EXISTS "Allow authenticated update dispatch_queue" ON public.dispatch_queue;

CREATE POLICY "Allow authenticated insert dispatch_queue" ON public.dispatch_queue FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow authenticated select dispatch_queue" ON public.dispatch_queue FOR SELECT USING (true);
CREATE POLICY "Allow authenticated update dispatch_queue" ON public.dispatch_queue FOR UPDATE USING (true);

GRANT ALL ON public.dispatch_queue TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
