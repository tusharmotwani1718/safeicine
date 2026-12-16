BEGIN;

ALTER TABLE public.prescription_photo_extractions
  ADD COLUMN verification jsonb,
  ADD CONSTRAINT prescription_verification_matches_review CHECK (
    verification IS NULL OR (
      review IS NOT NULL
      AND jsonb_typeof(verification) = 'array'
      AND jsonb_array_length(verification) = jsonb_array_length(review -> 'medicines')
    )
  );

GRANT UPDATE (verification)
  ON public.prescription_photo_extractions TO authenticated;

COMMIT;
