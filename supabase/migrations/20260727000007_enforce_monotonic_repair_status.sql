BEGIN;

-- CREATE FUNCTION TO PREVENT REPAIR STATUS REGRESSION
CREATE OR REPLACE FUNCTION check_repair_status_transition()
RETURNS TRIGGER AS $$
DECLARE
  old_rank INT;
  new_rank INT;
BEGIN
  -- If status is NULL or unchanged, allow
  IF OLD.repair_status IS NOT DISTINCT FROM NEW.repair_status THEN
    RETURN NEW;
  END IF;

  -- Map repair statuses to numeric ranks
  old_rank := CASE OLD.repair_status
    WHEN 'Submitted' THEN 10
    WHEN 'Accepted' THEN 20
    WHEN 'Pickup Assigned' THEN 30
    WHEN 'PickupAssigned' THEN 30
    WHEN 'Laptop Picked' THEN 40
    WHEN 'LaptopPicked' THEN 40
    WHEN 'Diagnosis' THEN 50
    WHEN 'Repairing' THEN 60
    WHEN 'Testing' THEN 70
    WHEN 'Returning' THEN 80
    WHEN 'Out For Delivery' THEN 80
    WHEN 'Delivered' THEN 90
    WHEN 'Completed' THEN 100
    WHEN 'Cancelled' THEN 999
    WHEN 'Rejected' THEN 999
    ELSE 0
  END;

  new_rank := CASE NEW.repair_status
    WHEN 'Submitted' THEN 10
    WHEN 'Accepted' THEN 20
    WHEN 'Pickup Assigned' THEN 30
    WHEN 'PickupAssigned' THEN 30
    WHEN 'Laptop Picked' THEN 40
    WHEN 'LaptopPicked' THEN 40
    WHEN 'Diagnosis' THEN 50
    WHEN 'Repairing' THEN 60
    WHEN 'Testing' THEN 70
    WHEN 'Returning' THEN 80
    WHEN 'Out For Delivery' THEN 80
    WHEN 'Delivered' THEN 90
    WHEN 'Completed' THEN 100
    WHEN 'Cancelled' THEN 999
    WHEN 'Rejected' THEN 999
    ELSE 0
  END;

  -- Allow explicit cancellations/rejections from any active non-terminal state
  IF NEW.repair_status IN ('Cancelled', 'Rejected') AND OLD.repair_status NOT IN ('Completed', 'Cancelled', 'Rejected') THEN
    RETURN NEW;
  END IF;

  -- Prevent status regression (setting status to a lower rank)
  IF old_rank > new_rank THEN
    RAISE WARNING 'Prevented repair status regression for ID %: % (rank %) -> % (rank %). Retaining higher rank status.',
      OLD.id, OLD.repair_status, old_rank, NEW.repair_status, new_rank;
    -- Retain the higher rank status!
    NEW.repair_status := OLD.repair_status;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_repair_status_regression ON public.repair_requests;
CREATE TRIGGER trg_prevent_repair_status_regression
  BEFORE UPDATE ON public.repair_requests
  FOR EACH ROW
  EXECUTE FUNCTION check_repair_status_transition();

NOTIFY pgrst, 'reload schema';

COMMIT;
