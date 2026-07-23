-- Migration 31: Add 'Consultation' to notifications_notification_type_check constraint

BEGIN;

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_notification_type_check;

ALTER TABLE public.notifications ADD CONSTRAINT notifications_notification_type_check 
  CHECK (notification_type IN ('System', 'Repair', 'Offer', 'Job', 'Consultation', 'General'));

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

NOTIFY pgrst, 'reload schema';

COMMIT;
