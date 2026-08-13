-- Migration: 20260813000009_update_repair_status_check_constraint.sql
-- Description: Drops and recreates repair_requests_repair_status_check constraint to include 'Travelling'

BEGIN;

-- 1. Drop existing CHECK constraint
ALTER TABLE public.repair_requests 
  DROP CONSTRAINT IF EXISTS repair_requests_repair_status_check;

-- 2. Add updated CHECK constraint including 'Travelling'
ALTER TABLE public.repair_requests
  ADD CONSTRAINT repair_requests_repair_status_check
  CHECK (repair_status IN (
    'Submitted',
    'Accepted',
    'Travelling',
    'Traveling',
    'TravellingToCustomer',
    'OnTheWay',
    'Pickup Assigned',
    'PickupAssigned',
    'Laptop Picked',
    'LaptopPicked',
    'Diagnosis',
    'Repairing',
    'Testing',
    'Completed',
    'Returning',
    'Out For Delivery',
    'Delivered',
    'Cancelled',
    'Rejected'
  ));

-- 3. Also ensure check_repair_status_transition trigger allows 'Travelling' (rank 25)
CREATE OR REPLACE FUNCTION check_repair_status_transition()
RETURNS TRIGGER AS $$
DECLARE
  old_rank INT;
  new_rank INT;
BEGIN
  IF OLD.repair_status IS NOT DISTINCT FROM NEW.repair_status THEN
    RETURN NEW;
  END IF;

  old_rank := CASE OLD.repair_status
    WHEN 'Submitted' THEN 10
    WHEN 'Accepted' THEN 20
    WHEN 'Travelling' THEN 25
    WHEN 'Traveling' THEN 25
    WHEN 'TravellingToCustomer' THEN 25
    WHEN 'OnTheWay' THEN 25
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
    WHEN 'Travelling' THEN 25
    WHEN 'Traveling' THEN 25
    WHEN 'TravellingToCustomer' THEN 25
    WHEN 'OnTheWay' THEN 25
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

  IF NEW.repair_status IN ('Cancelled', 'Rejected') AND OLD.repair_status NOT IN ('Completed', 'Cancelled', 'Rejected') THEN
    RETURN NEW;
  END IF;

  IF old_rank > new_rank THEN
    RAISE WARNING 'Prevented repair status regression for ID %: % (rank %) -> % (rank %). Retaining higher rank status.',
      OLD.id, OLD.repair_status, old_rank, NEW.repair_status, new_rank;
    NEW.repair_status := OLD.repair_status;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

NOTIFY pgrst, 'reload schema';

COMMIT;
