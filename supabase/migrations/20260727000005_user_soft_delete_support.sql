BEGIN;

-- Add soft delete metadata columns to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES public.profiles(id);

-- Ensure RLS policy allows authenticated Admins to execute DELETE on profiles
DROP POLICY IF EXISTS "Allow delete profiles" ON public.profiles;

CREATE POLICY "Allow delete profiles" ON public.profiles
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

COMMIT;
