-- Migration 32: Allow SELECT on consultation_bookings for slot conflict validation across all clients

BEGIN;

ALTER TABLE public.consultation_bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated users to check consultation_bookings availability" ON public.consultation_bookings;

CREATE POLICY "Allow authenticated users to check consultation_bookings availability"
  ON public.consultation_bookings FOR SELECT
  TO anon, authenticated, service_role
  USING (true);

GRANT SELECT ON public.consultation_bookings TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
