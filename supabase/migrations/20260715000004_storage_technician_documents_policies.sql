BEGIN;

-- Enable Row Level Security on storage.objects if not already enabled
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Drop existing policies for technician-documents bucket to make it idempotent
DROP POLICY IF EXISTS "Allow select objects in technician-documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow insert objects in technician-documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow update objects in technician-documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow delete objects in technician-documents" ON storage.objects;

-- 1. SELECT policy: Allow authenticated technicians to select/view objects they own, or admin
CREATE POLICY "Allow select objects in technician-documents" ON storage.objects
FOR SELECT USING (
  bucket_id = 'technician-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
);

-- 2. INSERT policy: Allow authenticated technicians to insert objects they own
CREATE POLICY "Allow insert objects in technician-documents" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'technician-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
);

-- 3. UPDATE policy: Allow authenticated technicians to update objects they own (required for upserts/replace)
CREATE POLICY "Allow update objects in technician-documents" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'technician-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
) WITH CHECK (
  bucket_id = 'technician-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
);

-- 4. DELETE policy: Allow authenticated technicians to delete objects they own
CREATE POLICY "Allow delete objects in technician-documents" ON storage.objects
FOR DELETE USING (
  bucket_id = 'technician-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
);

COMMIT;
