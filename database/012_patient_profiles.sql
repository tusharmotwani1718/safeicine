BEGIN;

CREATE TYPE public.patient_health_answer AS ENUM ('yes', 'no', 'not_sure');
CREATE TYPE public.patient_special_answer AS ENUM ('yes', 'no', 'not_sure', 'not_applicable');
CREATE TYPE public.patient_sex AS ENUM ('female', 'male', 'intersex', 'not_sure', 'prefer_not_to_say');

CREATE TABLE public.patient_profiles (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  age_years smallint CHECK (age_years BETWEEN 0 AND 130),
  weight_kg numeric(6,2) CHECK (weight_kg > 0 AND weight_kg <= 1000),
  sex_at_birth public.patient_sex,
  diabetes public.patient_health_answer,
  hypertension public.patient_health_answer,
  kidney_disease public.patient_health_answer,
  liver_disease public.patient_health_answer,
  heart_disease public.patient_health_answer,
  other_conditions text CHECK (length(btrim(other_conditions)) BETWEEN 1 AND 1000),
  drug_allergies public.patient_health_answer,
  allergy_details text CHECK (length(btrim(allergy_details)) BETWEEN 1 AND 1000),
  adverse_reactions public.patient_health_answer,
  reaction_details text CHECK (length(btrim(reaction_details)) BETWEEN 1 AND 1000),
  bleeding_history public.patient_health_answer,
  pregnancy public.patient_special_answer,
  breastfeeding public.patient_special_answer,
  alcohol_use public.patient_health_answer,
  alcohol_details text CHECK (length(btrim(alcohol_details)) BETWEEN 1 AND 1000),
  clinician_set_limits public.patient_health_answer,
  clinician_limit_details text CHECK (length(btrim(clinician_limit_details)) BETWEEN 1 AND 1000),
  egfr_value numeric(6,2) CHECK (egfr_value BETWEEN 0 AND 1000),
  egfr_date date,
  creatinine_clearance_value numeric(6,2) CHECK (creatinine_clearance_value BETWEEN 0 AND 1000),
  creatinine_clearance_date date,
  other_lab_results text CHECK (length(btrim(other_lab_results)) BETWEEN 1 AND 1000),
  version uuid NOT NULL DEFAULT gen_random_uuid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (egfr_date IS NULL OR egfr_value IS NOT NULL),
  CHECK (creatinine_clearance_date IS NULL OR creatinine_clearance_value IS NOT NULL)
);

ALTER TABLE public.patient_profiles ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.refresh_patient_profile_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.version := gen_random_uuid();
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER patient_profile_version_on_update
  BEFORE UPDATE ON public.patient_profiles
  FOR EACH ROW EXECUTE FUNCTION public.refresh_patient_profile_version();

REVOKE ALL ON public.patient_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.patient_profiles TO authenticated;
GRANT INSERT (
  age_years, weight_kg, sex_at_birth, diabetes, hypertension, kidney_disease,
  liver_disease, heart_disease, other_conditions, drug_allergies, allergy_details,
  adverse_reactions, reaction_details, bleeding_history, pregnancy, breastfeeding,
  alcohol_use, alcohol_details, clinician_set_limits, clinician_limit_details,
  egfr_value, egfr_date, creatinine_clearance_value, creatinine_clearance_date,
  other_lab_results
) ON public.patient_profiles TO authenticated;
GRANT UPDATE (
  age_years, weight_kg, sex_at_birth, diabetes, hypertension, kidney_disease,
  liver_disease, heart_disease, other_conditions, drug_allergies, allergy_details,
  adverse_reactions, reaction_details, bleeding_history, pregnancy, breastfeeding,
  alcohol_use, alcohol_details, clinician_set_limits, clinician_limit_details,
  egfr_value, egfr_date, creatinine_clearance_value, creatinine_clearance_date,
  other_lab_results
) ON public.patient_profiles TO authenticated;

CREATE POLICY patient_profile_read_own ON public.patient_profiles
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY patient_profile_insert_own ON public.patient_profiles
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY patient_profile_update_own ON public.patient_profiles
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

COMMIT;
