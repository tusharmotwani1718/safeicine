import type { CatalogIngredient } from "@/lib/medicines/catalog-types";

export type SafetyMedicine = {
  name: string;
  catalogId: number | null;
  strength: string | null;
  quantity: string | null;
  frequency: string | null;
};

export type SafetyProduct = {
  id: number;
  name: string;
  dosage_form: string | null;
  route: string | null;
  ingredients: CatalogIngredient[];
};

export type InteractionSeverity = "major" | "moderate" | "minor" | "unknown";

export type SafetyInteraction = {
  ingredient_a_id: number;
  ingredient_b_id: number;
  severity: InteractionSeverity;
  reason: string | null;
  reason_source: string | null;
};

export type SafetyDoseRule = {
  id: number;
  ingredient_id: number;
  rule_key: string | null;
  scope_medicine_id: number | null;
  route: string;
  unit: string;
  max_amount: number;
  period_hours: number;
  population: string;
  conditions: string;
  source: string;
  source_section: string | null;
};

export type SafetyCatalog = {
  products: SafetyProduct[];
  interactions: SafetyInteraction[];
  rules: SafetyDoseRule[];
};

export type DoseContext = {
  isAdult: boolean | null;
  needsIndividualLimit: boolean | null;
};

export type DoseQuestion = keyof DoseContext;

export type DoseReview = {
  usedSavedProfile: boolean;
  questions: DoseQuestion[];
  conflicts: { question: DoseQuestion; savedAnswer: boolean }[];
};

export type DoseContextIssue = "applicability_conflict" | "profile_unavailable";

export type DoseFinding = {
  ingredient: string;
  medicines: string[];
  outcome:
    "above_label_reference" | "within_label_reference" | "could_not_assess";
  issue?:
    | DoseContextIssue
    | "applicability_unknown"
    | "outside_scope"
    | "incomplete_list"
    | "uncertain_dose"
    | "repeated_product";
  amountMg: number | null;
  referenceMg: number;
  source: string;
  sourceSection: string | null;
};

export type SafetyResults = {
  takingCount: number;
  incompleteMedicines: string[];
  notSureCount: number;
  pendingPhotoCount: number;
  repeatedProducts: string[];
  duplicates: { ingredient: string; medicines: string[] }[];
  interactions: {
    ingredients: [string, string];
    medicines: string[];
    severity: InteractionSeverity;
    reason: string | null;
    source: string | null;
  }[];
  doses: DoseFinding[];
  ingredientsWithoutDoseRule: string[];
};

export type SafetyCheckResponse = SafetyResults & {
  doseReview: DoseReview | null;
};

export type EvidenceTarget =
  | { kind: "interaction"; ingredients: [string, string] }
  | { kind: "dose"; ingredient: string };

export type SafetyExplanation = {
  status: "explained" | "insufficient_evidence" | "unavailable";
  text: string;
  profileContext: string | null;
  profileIncluded: boolean;
  sources: { title: string; section: string | null; url: string }[];
};
