import { z } from "zod";

export const contextLabels = {
  hospital: "Hospital or clinic",
  specialty: "Specialty",
  prescriptionDate: "Prescription date",
  patientAge: "Patient age",
  diagnosis: "Diagnosis",
} as const;

export const medicineLabels = {
  name: "Medicine name",
  strength: "Strength",
  dosageForm: "Dosage form",
  quantity: "Quantity per dose",
  frequency: "Frequency",
  duration: "Duration",
  foodInstructions: "Food instructions",
} as const;

const textValue = z.string().nullable();
const fieldSchema = z.strictObject({
  raw: textValue,
  value: textValue,
  status: z.enum(["read", "needs_review", "not_written"]),
});

const contextSchema = z.strictObject({
  hospital: fieldSchema,
  specialty: fieldSchema,
  prescriptionDate: fieldSchema,
  patientAge: fieldSchema,
  diagnosis: fieldSchema,
});

const medicineSchema = z.strictObject({
  name: fieldSchema,
  strength: fieldSchema,
  dosageForm: fieldSchema,
  quantity: fieldSchema,
  frequency: fieldSchema,
  duration: fieldSchema,
  foodInstructions: fieldSchema,
});

export const extractionSchema = z.strictObject({
  documentStatus: z.enum([
    "readable",
    "partially_readable",
    "unreadable",
    "not_a_prescription",
  ]),
  rawText: textValue,
  context: contextSchema,
  medicines: z.array(
    z.strictObject({
      fields: medicineSchema,
      rawLine: textValue,
      sourceLine: z.number().int().nullable(),
    }),
  ),
});

const reviewText = z.string().trim().min(1).max(500).nullable();
export const reviewSchema = z.strictObject({
  context: z.strictObject({
    hospital: reviewText,
    specialty: reviewText,
    prescriptionDate: reviewText,
    patientAge: reviewText,
    diagnosis: reviewText,
  }),
  medicines: z.array(
    z.strictObject({
      name: reviewText,
      strength: reviewText,
      dosageForm: reviewText,
      quantity: reviewText,
      frequency: reviewText,
      duration: reviewText,
      foodInstructions: reviewText,
    }),
  ),
});

export type ExtractedField = z.infer<typeof fieldSchema>;
export type PrescriptionExtraction = z.infer<typeof extractionSchema>;
export type PrescriptionReview = z.infer<typeof reviewSchema>;
