-- Migration 20260727000009: Comprehensive fix for delivery_assignments_status_check constraint
-- Includes all status variants used by deliveryService, assignmentEngine, repairEngine, and UI dashboards.

DO $$
DECLARE
    constraint_rec RECORD;
BEGIN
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

ALTER TABLE public.delivery_assignments ADD CONSTRAINT delivery_assignments_status_check CHECK (
  status IN (
    'Assigned',
    'Accepted',
    'Travelling',
    'TravellingToCustomer',
    'TravellingToTechnician',
    'TravellingToCustomerForDelivery',
    'ReachedCustomer',
    'ReachedTechnician',
    'ReachedCustomerForDelivery',
    'PickupOTPVerified',
    'DeliveryOTPVerified',
    'DeviceCollected',
    'Picked',
    'DeliveredToTechnician',
    'Delivered to Technician',
    'WaitingForRepair',
    'CollectFromTechnician',
    'Picked from Technician',
    'Delivered to Customer',
    'Delivered',
    'Completed',
    'PendingAdminApproval',
    'Cancelled',
    'Expired',
    'None'
  )
);
