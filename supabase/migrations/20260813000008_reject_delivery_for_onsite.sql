-- Migration: 20260813000008_reject_delivery_for_onsite.sql
-- Description: Rejects creation of delivery_assignments for OnsiteRepair requests at the database level

BEGIN;

CREATE OR REPLACE FUNCTION check_delivery_assignment_service_flow()
RETURNS TRIGGER AS $$
DECLARE
  req_flow text;
BEGIN
  SELECT service_flow INTO req_flow
  FROM public.repair_requests
  WHERE id = NEW.repair_request_id;

  IF req_flow = 'OnsiteRepair' THEN
    RAISE EXCEPTION 'Cannot create delivery assignment for an OnsiteRepair job (ID: %). Delivery partner functionality is restricted to WorkshopRepair / PickupRequired jobs.', NEW.repair_request_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_reject_delivery_for_onsite ON public.delivery_assignments;
CREATE TRIGGER trg_reject_delivery_for_onsite
  BEFORE INSERT OR UPDATE ON public.delivery_assignments
  FOR EACH ROW
  EXECUTE FUNCTION check_delivery_assignment_service_flow();

NOTIFY pgrst, 'reload schema';

COMMIT;
