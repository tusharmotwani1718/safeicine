import { searchMedicines } from "@/lib/medicines/search";
import type { SupabaseServerClient } from "./batches";
import type {
  PrescriptionExtraction,
  PrescriptionReview,
} from "./extraction-schema";
import {
  catalogSearchName,
  currentVerification,
  hasCatalogConflict,
  type MedicineVerification,
} from "./verification";

export async function resolveVerification(
  supabase: SupabaseServerClient,
  extraction: PrescriptionExtraction,
  review: PrescriptionReview,
  requested: MedicineVerification[],
  previous: MedicineVerification[],
) {
  const verified: MedicineVerification[] = [];

  for (const [index, values] of review.medicines.entries()) {
    const decision = currentVerification(values, requested[index]);
    const catalog = decision.catalog;

    if (catalog?.status === "confirmed") {
      const prior = currentVerification(values, previous[index]).catalog;
      if (
        prior?.status === "confirmed" &&
        prior.medicineId === catalog.medicineId &&
        prior.productName
      ) {
        decision.catalog = prior;
      } else {
        const extractedName = extraction.medicines[index]?.fields.name;
        const name = extractedName
          ? catalogSearchName(values, extractedName)
          : null;
        if (!name) {
          return {
            error: `Enter a name for medicine ${index + 1} or mark its catalog match as Not sure.`,
            status: 400,
          } as const;
        }

        const { candidates, error } = await searchMedicines(supabase, {
          name,
          strength: values.strength,
          dosageForm: values.dosageForm,
        });
        if (error)
          return {
            error: "Could not verify the catalog match. Try saving again.",
            status: 503,
          } as const;

        const candidate = candidates?.find(
          ({ id }) => id === catalog.medicineId,
        );
        if (!candidate || hasCatalogConflict(candidate)) {
          return {
            error: `Check the name, strength, and dosage form for medicine ${index + 1}, then choose a catalog match again or mark it as Not sure.`,
            status: 400,
          } as const;
        }

        decision.catalog = { ...catalog, productName: candidate.name };
      }
    }

    verified.push(decision);
  }

  return { verified } as const;
}
