import { z } from "zod";

export const healthAnswer = z.enum(["yes", "no", "not_sure"]);
export const specialAnswer = z.enum([
  "yes",
  "no",
  "not_sure",
  "not_applicable",
]);
export const patientSex = z.enum([
  "female",
  "male",
  "intersex",
  "not_sure",
  "prefer_not_to_say",
]);

const answer = healthAnswer.nullable();
const special = specialAnswer.nullable();
const note = z
  .string()
  .trim()
  .max(1000)
  .transform((value) => value || null)
  .nullable();
const labValue = z.number().min(0).max(1000).multipleOf(0.01).nullable();
const reportDate = z.iso.date().nullable();

export const patientProfileValues = z
  .strictObject({
    age_years: z.number().int().min(0).max(130).nullable(),
    weight_kg: z.number().positive().max(1000).multipleOf(0.01).nullable(),
    sex_at_birth: patientSex.nullable(),
    diabetes: answer,
    hypertension: answer,
    kidney_disease: answer,
    liver_disease: answer,
    heart_disease: answer,
    other_conditions: note,
    drug_allergies: answer,
    allergy_details: note,
    adverse_reactions: answer,
    reaction_details: note,
    bleeding_history: answer,
    pregnancy: special,
    breastfeeding: special,
    alcohol_use: answer,
    alcohol_details: note,
    clinician_set_limits: answer,
    clinician_limit_details: note,
    egfr_value: labValue,
    egfr_date: reportDate,
    creatinine_clearance_value: labValue,
    creatinine_clearance_date: reportDate,
    other_lab_results: note,
  })
  .refine((values) => values.egfr_date === null || values.egfr_value !== null, {
    path: ["egfr_date"],
    message: "Enter the eGFR value with its date.",
  })
  .refine(
    (values) =>
      values.creatinine_clearance_date === null ||
      values.creatinine_clearance_value !== null,
    {
      path: ["creatinine_clearance_date"],
      message: "Enter the creatinine clearance value with its date.",
    },
  );

export const saveProfileRequest = z.strictObject({
  version: z.uuid().nullable(),
  values: patientProfileValues,
});

export type HealthAnswer = z.infer<typeof healthAnswer>;
export type SpecialAnswer = z.infer<typeof specialAnswer>;
export type PatientProfileValues = z.infer<typeof patientProfileValues>;
export type PatientProfile = PatientProfileValues & {
  version: string;
  updated_at: string;
};

export const emptyProfile: PatientProfileValues = {
  age_years: null,
  weight_kg: null,
  sex_at_birth: null,
  diabetes: null,
  hypertension: null,
  kidney_disease: null,
  liver_disease: null,
  heart_disease: null,
  other_conditions: null,
  drug_allergies: null,
  allergy_details: null,
  adverse_reactions: null,
  reaction_details: null,
  bleeding_history: null,
  pregnancy: null,
  breastfeeding: null,
  alcohol_use: null,
  alcohol_details: null,
  clinician_set_limits: null,
  clinician_limit_details: null,
  egfr_value: null,
  egfr_date: null,
  creatinine_clearance_value: null,
  creatinine_clearance_date: null,
  other_lab_results: null,
};
