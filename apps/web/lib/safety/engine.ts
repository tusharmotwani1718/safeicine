import { knownOralTabletExposure } from "./dose";
import type {
  DoseContext,
  DoseContextIssue,
  DoseFinding,
  InteractionSeverity,
  SafetyCatalog,
  SafetyDoseRule,
  SafetyMedicine,
  SafetyProduct,
  SafetyResults,
} from "./types";

type ProductUse = {
  product: SafetyProduct;
  entries: SafetyMedicine[];
};

type IngredientUse = {
  name: string;
  products: Map<number, ProductUse>;
};

type ListGaps = Pick<SafetyResults, "notSureCount" | "pendingPhotoCount">;

const severityOrder: Record<InteractionSeverity, number> = {
  major: 0,
  moderate: 1,
  minor: 2,
  unknown: 3,
};

function productNames(products: Iterable<ProductUse>) {
  return [...products].map(({ product }) => product.name).sort();
}

function productLabelDose(
  rule: SafetyDoseRule,
  ingredient: IngredientUse,
  patient: DoseContext & { issue?: DoseContextIssue },
  incompleteList: boolean,
): DoseFinding {
  const finding = {
    ingredient: ingredient.name,
    medicines: productNames(ingredient.products.values()),
    referenceMg: rule.max_amount,
    source: rule.source,
    sourceSection: rule.source_section,
  };

  let issue: DoseFinding["issue"];
  let amountMg = 0;
  if (patient.issue) {
    issue = patient.issue;
  } else if (
    patient.isAdult === false ||
    patient.needsIndividualLimit === true
  ) {
    issue = "outside_scope";
  } else if (incompleteList) {
    issue = "incomplete_list";
  } else {
    for (const { product, entries } of ingredient.products.values()) {
      if (entries.length > 1) {
        issue = "repeated_product";
        break;
      }

      const components = product.ingredients.filter(
        ({ id }) => id === rule.ingredient_id,
      );
      const amount =
        components.length === 1 && components[0] && entries[0]
          ? knownOralTabletExposure(entries[0], product, components[0])
          : null;
      if (amount === null || !Number.isFinite(amountMg + amount)) {
        issue = "uncertain_dose";
        break;
      }
      amountMg += amount;
    }

    if (
      !issue &&
      (patient.isAdult === null || patient.needsIndividualLimit === null)
    ) {
      issue = "applicability_unknown";
    }
  }

  if (issue) {
    return { ...finding, outcome: "could_not_assess", issue, amountMg: null };
  }

  return {
    ...finding,
    outcome:
      amountMg > rule.max_amount
        ? "above_label_reference"
        : "within_label_reference",
    amountMg,
  };
}

export function runSafetyChecks(
  taking: SafetyMedicine[],
  catalog: SafetyCatalog,
  patient: DoseContext & { issue?: DoseContextIssue },
  gaps: ListGaps,
): SafetyResults {
  const catalogById = new Map(
    catalog.products.map((product) => [product.id, product]),
  );
  const usedProducts = new Map<number, ProductUse>();
  const incompleteMedicines = new Set<string>();

  for (const medicine of taking) {
    const product =
      medicine.catalogId === null
        ? undefined
        : catalogById.get(medicine.catalogId);
    if (!product) {
      incompleteMedicines.add(medicine.name);
      continue;
    }
    const use = usedProducts.get(product.id);
    if (use) use.entries.push(medicine);
    else usedProducts.set(product.id, { product, entries: [medicine] });
  }

  const ingredients = new Map<number, IngredientUse>();
  for (const use of usedProducts.values()) {
    const { product } = use;
    if (!product.ingredients.length) incompleteMedicines.add(product.name);

    for (const { id, name } of product.ingredients) {
      if (id === null || !name) {
        incompleteMedicines.add(product.name);
        continue;
      }

      const known = ingredients.get(id);
      if (known) known.products.set(product.id, use);
      else
        ingredients.set(id, { name, products: new Map([[product.id, use]]) });
    }
  }

  const duplicates = [...ingredients.values()]
    .filter(({ products }) => products.size > 1)
    .map(({ name, products }) => ({
      ingredient: name,
      medicines: productNames(products.values()),
    }))
    .sort((a, b) => a.ingredient.localeCompare(b.ingredient));

  const interactions: SafetyResults["interactions"] = [];
  for (const interaction of catalog.interactions) {
    const first = ingredients.get(interaction.ingredient_a_id);
    const second = ingredients.get(interaction.ingredient_b_id);
    if (!first || !second) continue;

    const products = new Map([...first.products, ...second.products]);
    // A pair found only within a single product is not a cross-product interaction.
    if (products.size < 2) continue;
    interactions.push({
      ingredients: [first.name, second.name],
      medicines: productNames(products.values()),
      severity: interaction.severity,
      reason: interaction.reason,
      source: interaction.reason_source,
    });
  }
  interactions.sort(
    (a, b) =>
      severityOrder[a.severity] - severityOrder[b.severity] ||
      a.ingredients.join(" ").localeCompare(b.ingredients.join(" ")),
  );

  const incompleteList = Boolean(
    incompleteMedicines.size || gaps.notSureCount || gaps.pendingPhotoCount,
  );
  const doses: DoseFinding[] = [];
  const coveredIngredients = new Set<number>();
  for (const rule of catalog.rules) {
    const ingredient = ingredients.get(rule.ingredient_id);
    if (
      !ingredient ||
      rule.rule_key !== "crocin-advance-adult-oral-paracetamol-24h" ||
      rule.route !== "oral" ||
      rule.unit !== "mg" ||
      rule.period_hours !== 24 ||
      rule.population !== "adults" ||
      !Number.isFinite(rule.max_amount) ||
      rule.max_amount <= 0 ||
      rule.scope_medicine_id === null ||
      !ingredient.products.has(rule.scope_medicine_id)
    )
      continue;

    coveredIngredients.add(rule.ingredient_id);
    doses.push(productLabelDose(rule, ingredient, patient, incompleteList));
  }

  return {
    takingCount: taking.length,
    ...gaps,
    incompleteMedicines: [...incompleteMedicines].sort(),
    repeatedProducts: productNames(
      [...usedProducts.values()].filter(({ entries }) => entries.length > 1),
    ),
    duplicates,
    interactions,
    doses,
    ingredientsWithoutDoseRule: [...ingredients.entries()]
      .filter(([id]) => !coveredIngredients.has(id))
      .map(([, { name }]) => name)
      .sort(),
  };
}
