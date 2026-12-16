BEGIN;

CREATE TABLE public.prescription_photo_extractions (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  batch_id uuid NOT NULL,
  position integer NOT NULL CHECK (position > 0),
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'complete', 'failed')),
  attempt_id uuid NOT NULL,
  lease_until timestamptz,
  result jsonb,
  review jsonb,
  reviewed_at timestamptz,
  PRIMARY KEY (user_id, batch_id, position),
  FOREIGN KEY (user_id, batch_id) REFERENCES public.prescription_batches (user_id, id) ON DELETE CASCADE,
  CHECK ((status = 'processing') = (lease_until IS NOT NULL)),
  CHECK ((status = 'complete') = (result IS NOT NULL)),
  CHECK (result IS NULL OR jsonb_typeof(result) = 'object'),
  CHECK ((review IS NULL) = (reviewed_at IS NULL)),
  CHECK (review IS NULL OR (status = 'complete' AND jsonb_typeof(review) = 'object'))
);

ALTER TABLE public.prescription_photo_extractions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.prescription_photo_extractions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.prescription_photo_extractions TO authenticated;
GRANT INSERT (batch_id, position, attempt_id, lease_until)
  ON public.prescription_photo_extractions TO authenticated;
GRANT UPDATE (status, attempt_id, lease_until, result, review, reviewed_at)
  ON public.prescription_photo_extractions TO authenticated;

CREATE POLICY prescription_extraction_read_own
  ON public.prescription_photo_extractions FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY prescription_extraction_start_own
  ON public.prescription_photo_extractions FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.prescription_batches AS batch
      WHERE batch.user_id = (SELECT auth.uid())
        AND batch.id = batch_id
        AND position <= cardinality(batch.photo_extensions)
    )
  );

CREATE POLICY prescription_extraction_update_own
  ON public.prescription_photo_extractions FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

COMMIT;
