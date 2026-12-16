import {
  RAW,
  OUT,
  readCsv,
  writeCsv,
  ingredientColumns,
  type Ingredient,
} from "./utils/csv";
import { normalizeName } from "./utils/normalize-name";
import { dosageForm, parseComposition } from "./utils/parse-composition";
import { canonicalIngredient } from "./utils/ingredient-aliases";

type Row = {
  id: string;
  name: string;
  manufacturer_name: string;
  pack_size_label: string;
  Is_discontinued: string;
  short_composition1: string;
  short_composition2: string;
};

const seed = await readCsv<{
  id: string;
  name: string;
  normalized_name: string;
  ddinter_id: string;
}>(`${OUT}/ddinter_ingredients.csv`);

const ingredients: Ingredient[] = [];
const byCanonicalName = new Map<string, Ingredient>();
// Reserve IDs in the original source order, even for names that fold to an
// existing ingredient. Other IDs in this catalog snapshot stay stable.
const originalIds = new Map(
  seed.map((row) => [row.normalized_name, Number(row.id)]),
);
let nextId = Math.max(0, ...originalIds.values()) + 1;

for (const row of seed) {
  const canonical = canonicalIngredient(row.name, row.normalized_name);
  if (byCanonicalName.has(canonical.normalizedName)) {
    throw new Error(
      `Multiple DDInter IDs for ${canonical.normalizedName}. Review before importing.`,
    );
  }

  const ingredient = {
    id: Number(row.id),
    name: canonical.name,
    normalized_name: canonical.normalizedName,
    ddinter_id: row.ddinter_id || null,
  };
  ingredients.push(ingredient);
  byCanonicalName.set(ingredient.normalized_name, ingredient);
}

const medicines: object[] = [];
const compositions: object[] = [];
const unmatched = new Map<string, number>();
const status: Record<string, number> = {};
const ids = new Set<number>();
let matchedOccurrences = 0;

for (const row of await readCsv<Row>(`${RAW}/kaggle_medicines.csv`)) {
  const id = Number(row.id);
  if (!Number.isSafeInteger(id) || id <= 0 || ids.has(id) || !row.name.trim()) {
    throw new Error(`Invalid product ${row.id}`);
  }
  if (!["TRUE", "FALSE"].includes(row.Is_discontinued)) {
    throw new Error(`Invalid discontinued flag ${id}`);
  }

  ids.add(id);
  const form = dosageForm(row.pack_size_label);
  medicines.push({
    id,
    name: row.name.trim(),
    normalized_name: normalizeName(row.name),
    manufacturer: row.manufacturer_name.trim(),
    pack_size_label: row.pack_size_label.trim(),
    dosage_form: form,
    is_discontinued: row.Is_discontinued === "TRUE" ? "true" : "false",
  });

  for (const [index, raw] of [
    row.short_composition1,
    row.short_composition2,
  ].entries()) {
    if (!raw.trim()) continue;
    const { ingredientName, ...parsed } = parseComposition(raw, form);
    let ingredient: Ingredient | undefined;

    if (ingredientName) {
      const normalized = normalizeName(ingredientName);
      const canonical = canonicalIngredient(ingredientName, normalized);
      const originalId = originalIds.get(normalized) ?? nextId++;
      originalIds.set(normalized, originalId);

      ingredient = byCanonicalName.get(canonical.normalizedName);
      if (!ingredient) {
        ingredient = {
          id: originalId,
          name: canonical.name,
          normalized_name: canonical.normalizedName,
          ddinter_id: null,
        };
        byCanonicalName.set(canonical.normalizedName, ingredient);
        ingredients.push(ingredient);
      }

      if (ingredient.ddinter_id) matchedOccurrences++;
      else
        unmatched.set(
          canonical.normalizedName,
          (unmatched.get(canonical.normalizedName) ?? 0) + 1,
        );
    }

    status[parsed.parse_status] = (status[parsed.parse_status] ?? 0) + 1;
    compositions.push({
      medicine_id: id,
      ingredient_id: ingredient?.id ?? null,
      composition_position: index + 1,
      raw_composition: raw,
      ...parsed,
    });
  }
}

await writeCsv(`${OUT}/ingredients.csv`, ingredients, ingredientColumns);
await writeCsv(`${OUT}/medicines.csv`, medicines, [
  "id",
  "name",
  "normalized_name",
  "manufacturer",
  "pack_size_label",
  "dosage_form",
  "is_discontinued",
]);
await writeCsv(`${OUT}/medicine_ingredients.csv`, compositions, [
  "medicine_id",
  "ingredient_id",
  "composition_position",
  "raw_composition",
  "strength_value",
  "strength_unit",
  "basis_value",
  "basis_unit",
  "parse_status",
]);
await writeCsv(
  `${OUT}/unmatched_ingredients.csv`,
  [...unmatched]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count })),
  ["name", "count"],
);
console.log({
  medicines: medicines.length,
  compositions: compositions.length,
  ingredients: ingredients.length,
  matchedOccurrences,
  status,
});
