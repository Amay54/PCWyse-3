BEGIN;

-- Enable Row Level Security on storage.objects if not already enabled
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- 1. DROP existing policies if any to avoid duplicates
DROP POLICY IF EXISTS "Allow read storage objects" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated insert storage objects" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated update storage objects" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated delete storage objects" ON storage.objects;

-- 2. Create secure SELECT policy
CREATE POLICY "Allow read storage objects" ON storage.objects 
FOR SELECT USING (
  bucket_id = 'profile-images' OR 
  (auth.uid() IS NOT NULL AND bucket_id IN ('repair-images', 'repair-videos', 'technician-documents', 'consultation-files', 'support-attachments'))
);

-- 3. Create secure INSERT policy
CREATE POLICY "Allow authenticated insert storage objects" ON storage.objects 
FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL AND 
  bucket_id IN ('profile-images', 'repair-images', 'repair-videos', 'technician-documents', 'consultation-files', 'support-attachments')
);

-- 4. Create secure UPDATE policy (required for upserts)
CREATE POLICY "Allow authenticated update storage objects" ON storage.objects 
FOR UPDATE USING (
  auth.uid() IS NOT NULL AND 
  bucket_id IN ('profile-images', 'repair-images', 'repair-videos', 'technician-documents', 'consultation-files', 'support-attachments')
);

-- 5. Create secure DELETE policy
CREATE POLICY "Allow authenticated delete storage objects" ON storage.objects 
FOR DELETE USING (
  auth.uid() IS NOT NULL AND 
  bucket_id IN ('profile-images', 'repair-images', 'repair-videos', 'technician-documents', 'consultation-files', 'support-attachments')
);

COMMIT;
