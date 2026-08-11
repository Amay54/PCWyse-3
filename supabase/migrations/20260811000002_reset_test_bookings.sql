-- Migration: 20260811000002_reset_test_bookings.sql
-- Description: Safely wipe all test repair bookings and transaction data while preserving master data (users, profiles, catalog, settings).

BEGIN;

-- 1. Delete dependent transactional records
DELETE FROM public.repair_status_history;
DELETE FROM public.delivery_tracking;
DELETE FROM public.delivery_offers;
DELETE FROM public.technician_offers;
DELETE FROM public.dispatch_queue;
DELETE FROM public.delivery_assignments;
DELETE FROM public.payment_transactions;
DELETE FROM public.payments;
DELETE FROM public.video_consultations;
DELETE FROM public.consultation_bookings;
DELETE FROM public.customer_complaints;
DELETE FROM public.support_tickets;
DELETE FROM public.invoices;
DELETE FROM public.ratings;
DELETE FROM public.technician_reviews;
DELETE FROM public.delivery_partner_reviews;

-- Delete notifications related to repair requests / test bookings
DELETE FROM public.notifications WHERE repair_id IS NOT NULL OR message ILIKE '%repair%' OR message ILIKE '%booking%' OR message ILIKE '%pickup%' OR message ILIKE '%delivery%' OR message ILIKE '%otp%';

-- Delete activity logs associated with repair requests / test bookings
DELETE FROM public.activity_logs WHERE entity_type IN ('repair_request', 'delivery_assignment', 'payment', 'consultation', 'complaint', 'repair');

-- 2. Delete parent repair requests
DELETE FROM public.repair_requests;

COMMIT;
