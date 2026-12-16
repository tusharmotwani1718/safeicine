import { parseMedicationFrequency } from "@/lib/medications/frequency";
import { parseMedicationQuantity } from "@/lib/medications/quantity";
import { compareStrength } from "@/lib/medicines/strength";
import type { CatalogIngredient } from "@/lib/medicines/catalog-types";
import type { SafetyMedicine, SafetyProduct } from "./types";

function administrationsIn24Hours(written: string, quantity: number) {
  const frequency = parseMedicationFrequency(written);
  if (frequency?.kind === "daily") return frequency.count;
  if (frequency?.kind === "interval" && 24 % frequency.hours === 0) {
    return 24 / frequency.hours;
  }
  if (frequency?.kind === "slots") {
    // Slot notation includes the tablets at each time.
    const doses = [
      frequency.morning,
      frequency.afternoon,
      frequency.night,
    ].filter((dose) => dose > 0);
    return doses.every((dose) => dose === quantity) ? doses.length : null;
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

  const quantity = parseMedicationQuantity(medicine.quantity);
  if (quantity?.unit !== "tablet") return null;

  const administrations = administrationsIn24Hours(
    medicine.frequency,
    quantity.amount,
  );
  if (administrations === null) return null;

  const mg = ingredient.strength_value * quantity.amount * administrations;
  return Number.isFinite(mg) && mg > 0 ? mg : null;
}
