BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'prescription-images',
  'prescription-images',
  false,
  6291456,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
);

CREATE TABLE public.prescription_batches (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  storage_id uuid NOT NULL,
  photo_extensions text[] NOT NULL CHECK (
    cardinality(photo_extensions) BETWEEN 2 AND 4
    AND array_position(photo_extensions, NULL) IS NULL
    AND photo_extensions <@ ARRAY['jpg', 'png', 'webp']
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  UNIQUE (user_id, storage_id)
);

CREATE INDEX prescription_batches_history_idx
  ON public.prescription_batches (user_id, created_at DESC, id DESC);

ALTER TABLE public.prescription_batches ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.prescription_batches FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.prescription_batches TO authenticated;
GRANT INSERT (id, storage_id, photo_extensions) ON public.prescription_batches TO authenticated;

CREATE POLICY prescription_batches_read_own
  ON public.prescription_batches FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY prescription_images_read_own
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'prescription-images'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND owner_id = (SELECT auth.uid())::text
  );

CREATE POLICY prescription_images_upload_own
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'prescription-images'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (storage.foldername(name))[2] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND cardinality(storage.foldername(name)) = 2
    AND storage.filename(name) ~ '^[1-4]\.(jpg|png|webp)$'
  );

CREATE POLICY prescription_batches_save_complete
  ON public.prescription_batches FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND NOT EXISTS (
      SELECT 1
      FROM unnest(photo_extensions) WITH ORDINALITY AS photo(extension, position)
      WHERE NOT EXISTS (
        SELECT 1
        FROM storage.objects AS object
        WHERE object.bucket_id = 'prescription-images'
          AND object.owner_id = (SELECT auth.uid())::text
          AND object.name = user_id::text || '/' || storage_id::text || '/'
                            || photo.position::text || '.' || photo.extension
      )
    )
  );

CREATE POLICY prescription_images_clean_up_uncommitted
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'prescription-images'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND owner_id = (SELECT auth.uid())::text
    AND NOT EXISTS (
      SELECT 1
      FROM public.prescription_batches AS batch
      WHERE batch.user_id = (SELECT auth.uid())
        AND batch.storage_id::text = (storage.foldername(name))[2]
    )
  );

COMMIT;
