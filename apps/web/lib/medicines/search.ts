import type { SupabaseServerClient } from "@/lib/prescriptions/batches";
import type { CatalogMedicine, MedicineSearchInput } from "./catalog-types";
import { rankMedicines } from "./rank";

export async function searchMedicines(
  supabase: SupabaseServerClient,
  input: MedicineSearchInput,
) {
  const name = input.name.replaceAll("[?]", "?");
  const strength = input.strength?.normalize("NFKC").trim();
  const writtenAmount = strength?.match(
    /^(\d+(?:\.\d+)?)\s*(?:mg|mcg|[uµμ]g|g|gm|iu)$/i,
  )?.[1];
  // An OCR gap in a short brand can leave too few trigrams on its own.
  const query =
    name.includes("?") &&
    !/\d/.test(name) &&
    writtenAmount &&
    name.length + writtenAmount.length < 500
      ? `${name} ${writtenAmount}`
      : name;

  const { data, error } = await supabase.rpc("search_prescription_medicines", {
    p_name: query,
  });

  if (error) return { candidates: null, error };
  if (!Array.isArray(data)) {
    return {
      candidates: null,
      error: new Error("Unexpected catalog response"),
    };
  }
  return {
    candidates: rankMedicines(data as CatalogMedicine[], input),
    error: null,
  };
}
