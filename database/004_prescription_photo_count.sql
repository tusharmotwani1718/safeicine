BEGIN;

ALTER TABLE public.prescription_batches
  DROP CONSTRAINT prescription_batches_photo_extensions_check,
  ADD CONSTRAINT prescription_batches_photo_extensions_check CHECK (
    cardinality(photo_extensions) >= 1
    AND array_position(photo_extensions, NULL) IS NULL
    AND photo_extensions <@ ARRAY['jpg', 'png', 'webp']
  );

ALTER POLICY prescription_images_upload_own
  ON storage.objects
  WITH CHECK (
    bucket_id = 'prescription-images'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (storage.foldername(name))[2] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND cardinality(storage.foldername(name)) = 2
    AND storage.filename(name) ~ '^[1-9][0-9]*\.(jpg|png|webp)$'
    AND NOT EXISTS (
      SELECT 1
      FROM public.prescription_batches AS batch
      WHERE batch.user_id = (SELECT auth.uid())
        AND batch.storage_id::text = (storage.foldername(name))[2]
    )
  );

COMMIT;
