-- Migration 20260727000008: Update delivery_assignments_status_check constraint to include TravellingToCustomerForDelivery and all active status values

DO $$
DECLARE
    constraint_rec RECORD;
BEGIN
    -- Dynamically find and drop any existing status check constraint on delivery_assignments
    FOR constraint_rec IN 
        SELECT conname 
        FROM pg_constraint 
        WHERE conrelid = 'public.delivery_assignments'::regclass 
          AND contype = 'c' 
          AND conname LIKE '%status_check%'
    LOOP
        EXECUTE 'ALTER TABLE public.delivery_assignments DROP CONSTRAINT IF EXISTS ' || quote_ident(constraint_rec.conname);
    END LOOP;
END $$;

-- Re-apply expanded status check constraint including TravellingToCustomerForDelivery
ALTER TABLE public.delivery_assignments ADD CONSTRAINT delivery_assignments_status_check CHECK (
  status IN (
    'Assigned',
    'Accepted',
    'TravellingToCustomer',
    'ReachedCustomer',
    'PickupOTPVerified',
    'DeviceCollected',
    'TravellingToTechnician',
    'DeliveredToTechnician',
    'WaitingForRepair',
    'CollectFromTechnician',
    'TravellingToCustomerForDelivery',
    'ReachedCustomerForDelivery',
    'DeliveryOTPVerified',
    'Delivered',
    'Completed',
    'PendingAdminApproval',
    'Cancelled',
    'Expired',
    'None'
  )
);
