BEGIN;

CREATE TABLE public.prescription_medication_usage (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  batch_id uuid NOT NULL,
  position integer NOT NULL CHECK (position > 0),
  medicine_index integer NOT NULL CHECK (medicine_index >= 0),
  status text NOT NULL CHECK (status IN ('taking', 'not_taking', 'not_sure')),
  source_token text NOT NULL CHECK (source_token ~ '^[0-9a-f]{64}$'),
  version uuid NOT NULL DEFAULT gen_random_uuid(),
  PRIMARY KEY (user_id, batch_id, position, medicine_index),
  FOREIGN KEY (user_id, batch_id, position)
    REFERENCES public.prescription_photo_extractions (user_id, batch_id, position) ON DELETE CASCADE
);

CREATE TABLE public.manual_medications (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 500),
  strength text CHECK (length(strength) <= 500),
  dosage_form text CHECK (length(dosage_form) <= 500),
  quantity text CHECK (length(quantity) <= 500),
  frequency text CHECK (length(frequency) <= 500),
  catalog_medicine_id integer REFERENCES medical.medicines(id),
  catalog_name text CHECK (length(catalog_name) <= 500),
  status text NOT NULL CHECK (status IN ('taking', 'not_taking', 'not_sure')),
  version uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  CHECK ((catalog_medicine_id IS NULL) = (catalog_name IS NULL))
);

CREATE TABLE public.medication_list_confirmations (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  snapshot text NOT NULL CHECK (snapshot ~ '^[0-9a-f]{64}$'),
  confirmed_at timestamptz NOT NULL
);

ALTER TABLE public.prescription_medication_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_list_confirmations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.prescription_medication_usage, public.manual_medications,
  public.medication_list_confirmations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.prescription_medication_usage, public.manual_medications,
  public.medication_list_confirmations TO authenticated;
GRANT INSERT (batch_id, position, medicine_index, status, source_token),
  UPDATE (status, source_token, version)
  ON public.prescription_medication_usage TO authenticated;
GRANT INSERT (id, name, strength, dosage_form, quantity, frequency, catalog_medicine_id, catalog_name, status),
  UPDATE (name, strength, dosage_form, quantity, frequency, catalog_medicine_id, catalog_name, status, version)
  ON public.manual_medications TO authenticated;
GRANT INSERT (snapshot, confirmed_at), UPDATE (snapshot, confirmed_at)
  ON public.medication_list_confirmations TO authenticated;

CREATE POLICY medication_usage_owner ON public.prescription_medication_usage
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.prescription_photo_extractions AS photo
      WHERE photo.user_id = (SELECT auth.uid())
        AND photo.batch_id = prescription_medication_usage.batch_id
        AND photo.position = prescription_medication_usage.position
        AND photo.status = 'complete'
        AND photo.result -> 'medicines' -> prescription_medication_usage.medicine_index IS NOT NULL
    )
  );

CREATE POLICY manual_medication_owner ON public.manual_medications
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY medication_confirmation_owner ON public.medication_list_confirmations
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

COMMIT;
