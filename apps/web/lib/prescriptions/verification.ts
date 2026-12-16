import { z } from "zod";
import type { RankedMedicine } from "@/lib/medicines/catalog-types";
import {
  contextLabels,
  medicineLabels,
  type ExtractedField,
  type PrescriptionExtraction,
  type PrescriptionReview,
} from "./extraction-schema";

const fieldKeys = ["name", "strength", "quantity", "frequency"] as const;
export type VerificationField = (typeof fieldKeys)[number];
export type ReviewMedicine = PrescriptionReview["medicines"][number];

const text = z.string().trim().min(1).max(500).nullable();
const fieldDecision = z.strictObject({
  status: z.enum(["confirmed", "not_sure"]),
  value: text,
});

const catalogInput = z.strictObject({
  name: text,
  strength: text,
  dosageForm: text,
});

export const catalogDecision = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("not_sure"), input: catalogInput }),
  z.strictObject({
    status: z.literal("confirmed"),
    input: catalogInput,
    medicineId: z.number().int().positive().max(2147483647),
    productName: z.string().max(500).optional(),
  }),
]);

const medicineVerification = z.strictObject({
  fields: z.partialRecord(z.enum(fieldKeys), fieldDecision),
  catalog: catalogDecision.nullable(),
});

export const verificationSchema = z.array(medicineVerification);
export type MedicineVerification = z.infer<typeof medicineVerification>;
export type FieldDecision = z.infer<typeof fieldDecision>;
export type CatalogDecision = z.infer<typeof catalogDecision>;
type CatalogInput = z.infer<typeof catalogInput>;

export function isVerificationField(field: string): field is VerificationField {
  return fieldKeys.some((key) => key === field);
}

export function verificationInput(values: CatalogInput): CatalogInput {
  return {
    name: values.name,
    strength: values.strength,
    dosageForm: values.dosageForm,
  };
}

export function sameCatalogInput(a: CatalogInput, b: CatalogInput) {
  return (
    a.name === b.name &&
    a.strength === b.strength &&
    a.dosageForm === b.dosageForm
  );
}

export function currentVerification(
  values: ReviewMedicine,
  previous?: MedicineVerification,
): MedicineVerification {
  const fields: MedicineVerification["fields"] = {};
  for (const field of fieldKeys) {
    const decision = previous?.fields[field];
    if (
      decision &&
      decision.value === values[field] &&
      (decision.status === "not_sure" || values[field] !== null)
    ) {
      fields[field] = decision;
    }
  }

  const catalog = previous?.catalog ?? null;
  return {
    fields,
    catalog:
      catalog && sameCatalogInput(catalog.input, verificationInput(values))
        ? catalog
        : null,
  };
}

function transcribedValues<const K extends string>(
  labels: Record<K, string>,
  fields: Record<K, ExtractedField>,
) {
  return Object.fromEntries(
    (Object.keys(labels) as K[]).map((key) => [
      key,
      fields[key].value?.trim() || null,
    ]),
  ) as Record<K, string | null>;
}

export function initialReview(
  extraction: PrescriptionExtraction,
): PrescriptionReview {
  return {
    context: transcribedValues(contextLabels, extraction.context),
    medicines: extraction.medicines.map(({ fields }) =>
      transcribedValues(medicineLabels, fields),
    ),
  };
}

export function hasCatalogConflict(medicine: RankedMedicine) {
  return (
    medicine.strengthMatch === "mismatch" ||
    medicine.formMatch === "mismatch" ||
    medicine.releaseMatch === "mismatch"
  );
}

export function catalogSearchName(
  values: ReviewMedicine,
  extractedName: ExtractedField,
) {
  return (
    values.name ??
    (extractedName.status === "needs_review"
      ? extractedName.raw?.trim() || null
      : null)
  );
}
