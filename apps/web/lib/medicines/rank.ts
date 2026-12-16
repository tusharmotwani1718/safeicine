import type {
  CatalogMedicine,
  MatchEvidence,
  MedicineSearchInput,
  RankedMedicine,
} from "./catalog-types";
import { compareStrength } from "./strength";

const dosageForms: [string, RegExp][] = [
  ["drops", /\bdrops?\b/i],
  ["tablet", /\b(?:tablets?|tabs?)\b/i],
  ["capsule", /\b(?:capsules?|caps?)\b/i],
  ["suspension", /\bsuspensions?\b/i],
  ["syrup", /\bsyrups?\b/i],
  ["injection", /\b(?:injections?|inj|vials?|ampoules?)\b/i],
  ["solution", /\bsolutions?\b/i],
  ["cream", /\bcreams?\b/i],
  ["ointment", /\bointments?\b/i],
  ["gel", /\bgels?\b/i],
  ["powder", /\bpowders?\b/i],
  ["sachet", /\bsachets?\b/i],
  ["inhaler", /\binhalers?\b/i],
  ["spray", /\bsprays?\b/i],
  ["patch", /\bpatch(?:es)?\b/i],
  ["suppository", /\bsuppositor(?:y|ies)\b/i],
];

const formulations: [string, RegExp][] = [
  [
    "extended-release",
    /\b(?:er|xr|extended[ -]release|prolonged[ -]release)\b/i,
  ],
  ["sustained-release", /\b(?:sr|sustained[ -]release)\b/i],
  ["controlled-release", /\b(?:cr|controlled[ -]release)\b/i],
  ["modified-release", /\b(?:mr|modified[ -]release)\b/i],
  ["delayed-release", /\b(?:dr|delayed[ -]release)\b/i],
  ["immediate-release", /\b(?:ir|immediate[ -]release)\b/i],
  ["enteric-coated", /\b(?:ec|enteric[ -]coated)\b/i],
  ["dispersible", /\b(?:dt|dispersible)\b/i],
];

function findLabel(
  text: string | null | undefined,
  patterns: [string, RegExp][],
) {
  return text && patterns.find(([, pattern]) => pattern.test(text))?.[0];
}

function compareLabel(
  written: string | null | undefined,
  catalog: string | null | undefined,
): MatchEvidence {
  if (!written) return "not_provided";
  if (!catalog) return "unknown";
  return written === catalog ? "match" : "mismatch";
}

const strengthWeights: Record<MatchEvidence, number> = {
  match: 17,
  partial: 5,
  mismatch: -30,
  unknown: 0,
  not_provided: 0,
};

function formulationPoints(match: MatchEvidence) {
  return match === "match" ? 7 : match === "mismatch" ? -22 : 0;
}

export function rankMedicines(
  candidates: CatalogMedicine[],
  input: MedicineSearchInput,
) {
  const prescribedForm =
    findLabel(input.dosageForm, dosageForms) ||
    findLabel(input.name, dosageForms);
  const prescribedRelease =
    findLabel(input.dosageForm, formulations) ||
    findLabel(input.name, formulations);

  const ranked = candidates.map((candidate): RankedMedicine => {
    const strengthMatch = compareStrength(
      input.strength,
      candidate.ingredients,
    );
    const formMatch = compareLabel(
      prescribedForm,
      findLabel(candidate.name, dosageForms) ||
        findLabel(candidate.dosage_form, dosageForms),
    );
    const releaseMatch = compareLabel(
      prescribedRelease,
      findLabel(candidate.name, formulations) ||
        findLabel(candidate.pack_size_label, formulations),
    );
    const namePoints =
      candidate.name_match === "exact"
        ? 100
        : candidate.name_match === "normalized"
          ? 84 + candidate.name_similarity * 10
          : 40 + candidate.name_similarity * 47;

    return {
      ...candidate,
      strengthMatch,
      formMatch,
      releaseMatch,
      score:
        Math.round(
          100 *
            (namePoints +
              strengthWeights[strengthMatch] +
              formulationPoints(formMatch) +
              formulationPoints(releaseMatch) -
              (candidate.is_discontinued ? 8 : 0)),
        ) / 100,
    };
  });

  ranked.sort(
    (a, b) =>
      b.score - a.score || b.name_similarity - a.name_similarity || a.id - b.id,
  );

  // Multiple pack counts can represent the same product and composition.
  const seen = new Set<string>();
  const unique = ranked.filter((candidate) => {
    const key = JSON.stringify([
      candidate.normalized_name,
      candidate.manufacturer?.toLowerCase().trim(),
      candidate.dosage_form,
      candidate.ingredients.map((ingredient) => [
        ingredient.id ?? ingredient.raw_composition,
        ingredient.strength_value,
        ingredient.strength_unit,
        ingredient.basis_value,
        ingredient.basis_unit,
      ]),
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const limit = 8;
  const best = unique[0];
  if (!best || unique.length <= limit) return unique;

  // Leave room for close brand variants that the written details ruled down.
  const sameBrand = unique.filter(
    (candidate) => candidate.brand_key === best.brand_key,
  );
  const alternatives = new Set(
    [
      sameBrand.find((candidate) => candidate.strengthMatch === "mismatch"),
      sameBrand.find(
        (candidate) =>
          candidate.formMatch === "mismatch" ||
          candidate.releaseMatch === "mismatch",
      ),
    ].flatMap((candidate) => (candidate ? [candidate.id] : [])),
  );
  const chosen = new Set(alternatives);
  for (const candidate of unique) {
    if (chosen.size === limit) break;
    chosen.add(candidate.id);
  }
  return unique.filter((candidate) => chosen.has(candidate.id));
}
