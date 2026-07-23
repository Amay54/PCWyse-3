-- Migration 28: Add repair_request_id column, RLS policies, and notification trigger to consultation_bookings

BEGIN;

-- 1. Ensure repair_request_id column exists on consultation_bookings
ALTER TABLE public.consultation_bookings ADD COLUMN IF NOT EXISTS repair_request_id UUID REFERENCES public.repair_requests(id) ON DELETE SET NULL;

-- 2. Enable RLS and add policies for consultation_bookings
ALTER TABLE public.consultation_bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow customers to manage consultation_bookings" ON public.consultation_bookings;
CREATE POLICY "Allow customers to manage consultation_bookings"
  ON public.consultation_bookings FOR ALL
  USING (customer_id = auth.uid())
  WITH CHECK (customer_id = auth.uid());

DROP POLICY IF EXISTS "Allow technicians to view consultation_bookings" ON public.consultation_bookings;
CREATE POLICY "Allow technicians to view consultation_bookings"
  ON public.consultation_bookings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.technician_profiles tp
      WHERE tp.id = public.consultation_bookings.technician_id
        AND tp.profile_id = auth.uid()
    )
  );

-- 3. Automatic notification trigger function
CREATE OR REPLACE FUNCTION public.handle_new_consultation_booking_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_tech_profile_user_id UUID;
BEGIN
  SELECT profile_id INTO v_tech_profile_user_id
  FROM public.technician_profiles
  WHERE id = NEW.technician_id;

  IF v_tech_profile_user_id IS NOT NULL THEN
    INSERT INTO public.notifications (
      user_id,
      title,
      message,
      type,
      is_read,
      created_at
    ) VALUES (
      v_tech_profile_user_id,
      'Video Consultation Booked',
      'Video consultation scheduled for Repair #' || COALESCE(substring(NEW.repair_request_id::text from 1 for 8), 'N/A') || ' on ' || NEW.scheduled_date || ' at ' || NEW.scheduled_time,
      'Consultation',
      false,
      NOW()
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_new_consultation_booking_notification ON public.consultation_bookings;

CREATE TRIGGER trg_new_consultation_booking_notification
  AFTER INSERT ON public.consultation_bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_consultation_booking_notification();

GRANT ALL ON public.consultation_bookings TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
