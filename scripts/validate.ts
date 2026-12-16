import { OUT, readCsv } from "./utils/csv";
import { canonicalIngredient } from "./utils/ingredient-aliases";

type Row = Record<string, string>;

const [ingredients, medicines, compositions, interactions] = await Promise.all([
  readCsv<Row>(`${OUT}/ingredients.csv`),
  readCsv<Row>(`${OUT}/medicines.csv`),
  readCsv<Row>(`${OUT}/medicine_ingredients.csv`),
  readCsv<Row>(`${OUT}/drug_interactions.csv`),
]);
const ingredientIds = new Set(ingredients.map(({ id }) => id));
const medicineIds = new Set(medicines.map(({ id }) => id));

function assert(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}

assert(
  ingredientIds.size === ingredients.length &&
    medicineIds.size === medicines.length,
  "Duplicate ID",
);
assert(
  new Set(ingredients.map(({ normalized_name }) => normalized_name)).size ===
    ingredients.length,
  "Duplicate ingredient name",
);
assert(
  new Set(
    compositions.map((row) => `${row.medicine_id}:${row.composition_position}`),
  ).size === compositions.length,
  "Duplicate composition",
);
assert(
  new Set(
    interactions.map((row) => `${row.ingredient_a_id}:${row.ingredient_b_id}`),
  ).size === interactions.length,
  "Duplicate pair",
);

for (const ingredient of ingredients) {
  const name = ingredient.normalized_name!;
  assert(
    canonicalIngredient(ingredient.name!, name).normalizedName === name,
    `Non-canonical ingredient ${name}`,
  );
}
for (const row of compositions) {
  assert(
    medicineIds.has(row.medicine_id!) &&
      (!row.ingredient_id || ingredientIds.has(row.ingredient_id)),
    "Broken composition reference",
  );
}
for (const row of interactions) {
  assert(
    ingredientIds.has(row.ingredient_a_id!) &&
      ingredientIds.has(row.ingredient_b_id!) &&
      Number(row.ingredient_a_id) < Number(row.ingredient_b_id),
    "Invalid pair",
  );
}

assert(
  medicines.length === 253973 &&
    compositions.length === 366144 &&
    interactions.length === 160235,
  "Unexpected counts for supplied snapshot",
);
console.log("Validation passed", {
  ingredients: ingredients.length,
  medicines: medicines.length,
  compositions: compositions.length,
  interactions: interactions.length,
});
