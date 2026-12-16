export type MedicineSearchInput = {
  name: string;
  strength?: string | null;
  dosageForm?: string | null;
};

export type CatalogIngredient = {
  id: number | null;
  name: string | null;
  raw_composition: string;
  strength_value: number | null;
  strength_unit: string | null;
  basis_value: number | null;
  basis_unit: string | null;
  parse_status: "parsed" | "partial" | "unresolved";
};

export type CatalogMedicine = {
  id: number;
  name: string;
  normalized_name: string;
  brand_key: string;
  manufacturer: string | null;
  pack_size_label: string | null;
  dosage_form: string | null;
  is_discontinued: boolean;
  name_match: "exact" | "normalized" | "fuzzy";
  name_similarity: number;
  ingredients: CatalogIngredient[];
};

export type MatchEvidence =
  "match" | "partial" | "mismatch" | "unknown" | "not_provided";

export type RankedMedicine = CatalogMedicine & {
  strengthMatch: MatchEvidence;
  formMatch: MatchEvidence;
  releaseMatch: MatchEvidence;
  score: number;
};
