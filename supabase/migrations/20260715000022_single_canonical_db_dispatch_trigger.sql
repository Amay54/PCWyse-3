-- Single Canonical DB Dispatch Trigger & RLS Fix (Migration 22)
BEGIN;

-- 1. Enable RLS and grant policies on dispatch_queue
ALTER TABLE public.dispatch_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated insert dispatch_queue" ON public.dispatch_queue;
DROP POLICY IF EXISTS "Allow authenticated select dispatch_queue" ON public.dispatch_queue;
DROP POLICY IF EXISTS "Allow authenticated update dispatch_queue" ON public.dispatch_queue;

CREATE POLICY "Allow authenticated insert dispatch_queue" ON public.dispatch_queue FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow authenticated select dispatch_queue" ON public.dispatch_queue FOR SELECT USING (true);
CREATE POLICY "Allow authenticated update dispatch_queue" ON public.dispatch_queue FOR UPDATE USING (true);

GRANT ALL ON public.dispatch_queue TO anon, authenticated, service_role;

-- 2. Enable RLS and grant policies on technician_offers
ALTER TABLE public.technician_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated insert technician offers" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow authenticated select technician offers" ON public.technician_offers;
DROP POLICY IF EXISTS "Allow authenticated update technician offers" ON public.technician_offers;

CREATE POLICY "Allow authenticated insert technician offers" ON public.technician_offers FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow authenticated select technician offers" ON public.technician_offers FOR SELECT USING (true);
CREATE POLICY "Allow authenticated update technician offers" ON public.technician_offers FOR UPDATE USING (true);

GRANT ALL ON public.technician_offers TO anon, authenticated, service_role;

-- 3. Enable RLS and grant policies on notifications
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow authenticated select notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow authenticated update notifications" ON public.notifications;

CREATE POLICY "Allow authenticated insert notifications" ON public.notifications FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow authenticated select notifications" ON public.notifications FOR SELECT USING (true);
CREATE POLICY "Allow authenticated update notifications" ON public.notifications FOR UPDATE USING (true);

GRANT ALL ON public.notifications TO anon, authenticated, service_role;

-- 4. Drop any existing duplicate trigger definitions
DROP TRIGGER IF EXISTS trigger_new_repair_dispatch ON public.repair_requests;
DROP TRIGGER IF EXISTS trigger_handle_new_repair_dispatch ON public.repair_requests;

-- 5. Create single canonical trigger function with SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.handle_new_repair_dispatch()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert into dispatch_queue for background engine processing
  INSERT INTO public.dispatch_queue (repair_request_id, round, escalate_at, processed)
  VALUES (
    NEW.id,
    1,
    timezone('utc'::text, now()) + interval '60 seconds',
    false
  )
  ON CONFLICT DO NOTHING;

  -- Immediately attempt candidate matching and broadcast offer creation
  BEGIN
    PERFORM public.process_dispatch_queue();
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'process_dispatch_queue exception: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.handle_new_repair_dispatch() TO anon, authenticated, service_role;

-- 6. Create single AFTER INSERT trigger on repair_requests
CREATE TRIGGER trigger_handle_new_repair_dispatch
  AFTER INSERT ON public.repair_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_repair_dispatch();

NOTIFY pgrst, 'reload schema';

COMMIT;
