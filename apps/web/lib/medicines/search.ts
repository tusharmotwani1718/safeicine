import type { SupabaseServerClient } from "@/lib/prescriptions/batches";
import type { CatalogMedicine, MedicineSearchInput } from "./catalog-types";
import { rankMedicines } from "./rank";

export async function searchMedicines(
  supabase: SupabaseServerClient,
  input: MedicineSearchInput,
) {
  const { data, error } = await supabase.rpc("search_prescription_medicines", {
    p_name: input.name,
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
