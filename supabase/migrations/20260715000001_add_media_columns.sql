BEGIN;

-- 1. Alter repair_requests table to add image_url and video_url columns if they do not exist
ALTER TABLE public.repair_requests ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE public.repair_requests ADD COLUMN IF NOT EXISTS video_url text;

COMMIT;
