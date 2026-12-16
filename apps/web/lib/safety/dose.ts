import { compareStrength } from "@/lib/medicines/strength";
import type { CatalogIngredient } from "@/lib/medicines/catalog-types";
import type { SafetyMedicine, SafetyProduct } from "./types";

// BD/BID and TDS/TID are used only for a verified oral frequency.
// Ambiguous abbreviations such as OD, QD and as-needed directions stay unresolved.
const dailyFrequencies: [RegExp, number][] = [
  [/^(?:daily|once (?:daily|a day|per day))$/, 1],
  [/^(?:bd|bid|twice (?:daily|a day|per day))$/, 2],
  [/^(?:tds|tid|thrice (?:daily|a day|per day))$/, 3],
  [/^(?:qid|four times (?:daily|a day|per day))$/, 4],
];

function tabletQuantity(written: string) {
  const value = written.trim().toLowerCase().replaceAll("⁄", "/");
  const match = value.match(
    /^(\d+(?:\.\d+|\s*\/\s*\d+)?|[¼½¾])\s*(?:tablets?|tabs?\.?)$/,
  );
  if (!match) return null;

  const [numerator, denominator = 1] = match[1]!
    .normalize("NFKC")
    .split(/[/⁄]/)
    .map(Number);
  const amount = numerator! / denominator;
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function administrationsIn24Hours(written: string, quantity: number) {
  const text = written
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  const fixed = dailyFrequencies.find(([pattern]) => pattern.test(text));
  if (fixed) return fixed[1];

  const explicitCount = text.match(
    /^(\d+) (?:time|times) (?:daily|a day|per day)$/,
  );
  if (explicitCount) {
    const count = Number(explicitCount[1]);
    return Number.isSafeInteger(count) && count > 0 ? count : null;
  }

  const interval = text.match(/^every (\d{1,2}) (?:hours?|hrs?)$/);
  if (interval) {
    const hours = Number(interval[1]);
    return hours > 0 && 24 % hours === 0 ? 24 / hours : null;
  }

  // A slot notation already specifies the tablets at each time. Require it
  // to agree with the verified quantity rather than multiplying it twice.
  if (/^\d{1,2}\s*-\s*\d{1,2}\s*-\s*\d{1,2}$/.test(text)) {
    const doses = text
      .split("-")
      .map(Number)
      .filter((dose) => dose > 0);
    return doses.length && doses.every((dose) => dose === quantity)
      ? doses.length
      : null;
  }

  return null;
}

export function knownOralTabletExposure(
  medicine: SafetyMedicine,
  product: SafetyProduct,
  ingredient: CatalogIngredient,
) {
  if (
    product.route !== "oral" ||
    product.dosage_form !== "tablet" ||
    !medicine.strength ||
    !medicine.quantity ||
    !medicine.frequency ||
    compareStrength(medicine.strength, product.ingredients) !== "match" ||
    ingredient.parse_status !== "parsed" ||
    ingredient.basis_unit !== "tablet" ||
    ingredient.basis_value !== 1 ||
    ingredient.strength_unit !== "mg" ||
    !ingredient.strength_value
  )
    return null;

  const quantity = tabletQuantity(medicine.quantity);
  if (quantity === null) return null;

  const administrations = administrationsIn24Hours(
    medicine.frequency,
    quantity,
  );
  if (administrations === null) return null;

  const mg = ingredient.strength_value * quantity * administrations;
  return Number.isFinite(mg) && mg > 0 ? mg : null;
}
