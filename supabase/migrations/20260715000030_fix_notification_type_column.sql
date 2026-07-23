-- Migration 30: Fix notification trigger function to set notification_type = 'Consultation'

BEGIN;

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
      notification_type,
      priority,
      is_read,
      created_at
    ) VALUES (
      v_tech_profile_user_id,
      'Video Consultation Booked',
      'Video consultation scheduled for Repair #' || COALESCE(substring(NEW.repair_request_id::text from 1 for 8), 'N/A') || ' on ' || NEW.scheduled_date || ' at ' || NEW.scheduled_time,
      'Consultation',
      'Medium',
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

NOTIFY pgrst, 'reload schema';

COMMIT;
