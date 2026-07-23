-- Single Canonical Database Trigger Dispatch Engine
BEGIN;

-- 1. Updated handle_new_repair_dispatch trigger function
CREATE OR REPLACE FUNCTION public.handle_new_repair_dispatch()
RETURNS trigger AS $$
BEGIN
  -- Insert into dispatch_queue
  INSERT INTO public.dispatch_queue (repair_request_id, round, escalate_at, processed)
  VALUES (NEW.id, 1, timezone('utc'::text, now()), false)
  ON CONFLICT DO NOTHING;

  -- Synchronously execute process_dispatch_queue to match technicians, insert offers and notifications
  PERFORM public.process_dispatch_queue();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Re-attach trigger after insert on repair_requests
DROP TRIGGER IF EXISTS trigger_handle_new_repair_dispatch ON public.repair_requests;

CREATE TRIGGER trigger_handle_new_repair_dispatch
  AFTER INSERT ON public.repair_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_repair_dispatch();

GRANT EXECUTE ON FUNCTION public.handle_new_repair_dispatch() TO anon, authenticated, service_role;

COMMIT;
