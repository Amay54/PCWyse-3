-- Final Storage Schema Migration for Phase 3 — Create delivery-documents bucket & secure RLS policies
-- Safe, idempotent, and configures private access constraints.

BEGIN;

-- 1. Create storage bucket for delivery-documents if it does not already exist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'delivery-documents',
  'delivery-documents',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Drop existing policies for delivery-documents bucket to make it idempotent
DROP POLICY IF EXISTS "Allow select objects in delivery-documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow insert objects in delivery-documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow update objects in delivery-documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow delete objects in delivery-documents" ON storage.objects;

-- 3. SELECT policy: Allow authenticated delivery partners to select/view objects they own, or admin
CREATE POLICY "Allow select objects in delivery-documents" ON storage.objects
FOR SELECT USING (
  bucket_id = 'delivery-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
);

-- 4. INSERT policy: Allow authenticated delivery partners to insert objects they own
CREATE POLICY "Allow insert objects in delivery-documents" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'delivery-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
);

-- 5. UPDATE policy: Allow authenticated delivery partners to update/upsert objects they own
CREATE POLICY "Allow update objects in delivery-documents" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'delivery-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
) WITH CHECK (
  bucket_id = 'delivery-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
);

-- 6. DELETE policy: Allow authenticated delivery partners to delete objects they own
CREATE POLICY "Allow delete objects in delivery-documents" ON storage.objects
FOR DELETE USING (
  bucket_id = 'delivery-documents' AND (
    auth.uid() IS NOT NULL AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') = 'admin'
    )
  )
);

COMMIT;
