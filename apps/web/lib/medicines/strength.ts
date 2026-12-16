import type { CatalogIngredient, MatchEvidence } from "./catalog-types";

type Strength = {
  amount: number;
  unit: "mg" | "iu";
  basis: "ml" | "tablet" | "capsule" | null;
};

const units = "mg|mcg|[µμu]g|g|gm|iu";
const measure = new RegExp(
  `^(\\d+(?:\\.\\d+)?)\\s*(${units})(?:\\s*/\\s*(?:(\\d+(?:\\.\\d+)?)\\s*)?(ml|tablets?|tabs?|capsules?|caps?))?$`,
);
const comboWithSharedUnit = new RegExp(
  `^((?:\\d+(?:\\.\\d+)?\\s*[/+]\\s*)+\\d+(?:\\.\\d+)?)\\s*(${units})$`,
);
const comboWithSeparateUnits = new RegExp(
  `(?<=${units})\\s*/\\s*(?=\\d+(?:\\.\\d+)?\\s*(?:${units})\\b)`,
);

function canonicalStrength(
  amount: number,
  unit: string,
  basisAmount: number,
  basisUnit: string | null,
): Strength | null {
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isFinite(basisAmount) ||
    basisAmount <= 0
  ) {
    return null;
  }

  const multiplier =
    unit === "g" || unit === "gm"
      ? 1000
      : unit === "mg" || unit === "iu"
        ? 1
        : /^(mcg|[µμu]g)$/.test(unit)
          ? 0.001
          : null;
  if (multiplier === null) return null;

  const basis =
    basisUnit === "ml"
      ? "ml"
      : basisUnit && /^tabs?(?:lets?)?$/.test(basisUnit)
        ? "tablet"
        : basisUnit && /^cap(s|sules?)?$/.test(basisUnit)
          ? "capsule"
          : null;
  if (basisUnit && !basis) return null;

  return {
    amount: (amount * multiplier) / basisAmount,
    unit: unit === "iu" ? "iu" : "mg",
    basis,
  };
}

function parseWrittenStrength(value: string) {
  const text = value
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\bper\b/g, "/");
  const shared = text.match(comboWithSharedUnit);
  const parts = shared
    ? shared[1]!.split(/[+/]/).map((amount) => `${amount.trim()} ${shared[2]}`)
    : text.split("+").flatMap((part) => part.split(comboWithSeparateUnits));

  const strengths: Strength[] = [];
  for (const part of parts) {
    const match = part.trim().match(measure);
    if (!match) return null;

    const strength = canonicalStrength(
      Number(match[1]),
      match[2]!,
      Number(match[3] ?? 1),
      match[4] ?? null,
    );
    if (!strength) return null;
    strengths.push(strength);
  }
  return strengths;
}

function canCompare(written: Strength, catalog: Strength) {
  if (written.unit !== catalog.unit) return false;
  if (written.basis === catalog.basis) return true;
  // A plain amount can be compared against the amount per tablet or capsule.
  return (
    written.basis === null &&
    (catalog.basis === "tablet" || catalog.basis === "capsule")
  );
}

export function compareStrength(
  written: string | null | undefined,
  ingredients: CatalogIngredient[],
): MatchEvidence {
  if (!written?.trim()) return "not_provided";
  const expected = parseWrittenStrength(written);
  if (!expected || !ingredients.length) return "unknown";

  const known = ingredients.flatMap((ingredient) => {
    const { strength_value, strength_unit, basis_value, basis_unit } =
      ingredient;
    if (strength_value === null || !strength_unit) return [];
    const strength = canonicalStrength(
      strength_value,
      strength_unit.toLowerCase(),
      basis_value ?? 1,
      basis_unit?.toLowerCase() ?? null,
    );
    return strength ? [strength] : [];
  });

  const unused = [...known];
  let matched = 0;
  for (const strength of expected) {
    const found = unused.findIndex(
      (candidate) =>
        canCompare(strength, candidate) &&
        Math.abs(candidate.amount - strength.amount) <=
          Math.max(candidate.amount, strength.amount) * 1e-9,
    );
    if (found >= 0) {
      unused.splice(found, 1);
      matched++;
    }
  }

  if (matched === expected.length && matched === ingredients.length)
    return "match";
  if (matched === expected.length) return "partial";

  const fullyComparable =
    known.length === ingredients.length &&
    expected.every((strength) =>
      known.some((candidate) => canCompare(strength, candidate)),
    );

  if (fullyComparable) return "mismatch";
  return matched ? "partial" : "unknown";
}
