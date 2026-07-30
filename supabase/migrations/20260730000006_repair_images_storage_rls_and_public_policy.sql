-- Migration 20260730000006: Repair Images & Videos Storage Bucket RLS & Public Access Hardening

-- 1. Ensure Storage Buckets repair-images and repair-videos exist and are set to Public
INSERT INTO storage.buckets (id, name, public)
VALUES ('repair-images', 'repair-images', true),
       ('repair-videos', 'repair-videos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- 2. Permissive RLS Policies on storage.objects for repair-images and repair-videos
DROP POLICY IF EXISTS "Public Select repair-images" ON storage.objects;
CREATE POLICY "Public Select repair-images" 
    ON storage.objects FOR SELECT 
    USING (bucket_id IN ('repair-images', 'repair-videos'));

DROP POLICY IF EXISTS "Public Insert repair-images" ON storage.objects;
CREATE POLICY "Public Insert repair-images" 
    ON storage.objects FOR INSERT 
    WITH CHECK (bucket_id IN ('repair-images', 'repair-videos'));

DROP POLICY IF EXISTS "Public Update repair-images" ON storage.objects;
CREATE POLICY "Public Update repair-images" 
    ON storage.objects FOR UPDATE 
    USING (bucket_id IN ('repair-images', 'repair-videos'));

DROP POLICY IF EXISTS "Public Delete repair-images" ON storage.objects;
CREATE POLICY "Public Delete repair-images" 
    ON storage.objects FOR DELETE 
    USING (bucket_id IN ('repair-images', 'repair-videos'));
