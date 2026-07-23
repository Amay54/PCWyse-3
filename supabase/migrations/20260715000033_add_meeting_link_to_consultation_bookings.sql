-- Migration 33: Add meeting_link column to consultation_bookings table and reload schema cache

BEGIN;

ALTER TABLE public.consultation_bookings 
  ADD COLUMN IF NOT EXISTS meeting_link TEXT NULL;

GRANT ALL ON public.consultation_bookings TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
