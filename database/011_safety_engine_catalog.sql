BEGIN;

-- A dosage form alone does not establish the route for the dose engine.
CREATE TABLE medical.safety_product_routes (
  medicine_id integer PRIMARY KEY REFERENCES medical.medicines(id),
  route text NOT NULL,
  source text NOT NULL
);

INSERT INTO medical.safety_product_routes (medicine_id, route, source)
SELECT scope_medicine_id, route, source
FROM medical.ingredient_dose_limits
WHERE rule_key = 'crocin-advance-adult-oral-paracetamol-24h';

INSERT INTO medical.safety_product_routes (medicine_id, route, source)
SELECT medicine.id, 'oral', labels.source
FROM medical.medicines AS medicine
JOIN (VALUES
  ('dolo 650 tablet', 'https://www.microlabsltd.com/news'),
  ('combiflam tablet', 'https://www.sanofi.com/assets/countries/india/docs/consumer-healthcare/for-healthcare-professionals/products-information/Combiflam-Tablets-PI-Jan-2026.pdf#page=1')
) AS labels(name, source) ON labels.name = medicine.normalized_name;

-- Return catalog data for the requested products, with no access to
-- other users' prescriptions or medication lists.
CREATE FUNCTION public.get_medication_safety_catalog(p_medicine_ids integer[])
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH products AS MATERIALIZED (
    SELECT medicine.id, medicine.name, medicine.dosage_form, evidence.route
    FROM medical.medicines AS medicine
    LEFT JOIN medical.safety_product_routes AS evidence
      ON evidence.medicine_id = medicine.id
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND medicine.id = ANY (p_medicine_ids)
  ),
  ingredients AS MATERIALIZED (
    SELECT link.*, ingredient.name
    FROM products
    JOIN medical.medicine_ingredients AS link ON link.medicine_id = products.id
    LEFT JOIN medical.ingredients AS ingredient ON ingredient.id = link.ingredient_id
  ),
  ingredient_ids AS MATERIALIZED (
    SELECT DISTINCT ingredient_id AS id FROM ingredients WHERE ingredient_id IS NOT NULL
  )
  SELECT jsonb_build_object(
    'products', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', product.id,
        'name', product.name,
        'dosage_form', product.dosage_form,
        'route', product.route,
        'ingredients', coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'id', ingredient.ingredient_id,
            'name', ingredient.name,
            'raw_composition', ingredient.raw_composition,
            'strength_value', ingredient.strength_value,
            'strength_unit', ingredient.strength_unit,
            'basis_value', ingredient.basis_value,
            'basis_unit', ingredient.basis_unit,
            'parse_status', ingredient.parse_status
          ) ORDER BY ingredient.composition_position)
          FROM ingredients AS ingredient
          WHERE ingredient.medicine_id = product.id
        ), '[]'::jsonb)
      ) ORDER BY product.id)
      FROM products AS product
    ), '[]'::jsonb),
    'interactions', coalesce((
      SELECT jsonb_agg(to_jsonb(interaction))
      FROM ingredient_ids AS a
      JOIN medical.drug_interactions AS interaction ON interaction.ingredient_a_id = a.id
      JOIN ingredient_ids AS b ON interaction.ingredient_b_id = b.id
    ), '[]'::jsonb),
    'rules', coalesce((
      SELECT jsonb_agg(to_jsonb(rule))
      FROM ingredient_ids AS ingredient
      JOIN medical.ingredient_dose_limits AS rule ON rule.ingredient_id = ingredient.id
      WHERE rule.scope_medicine_id IS NULL
         OR EXISTS (SELECT 1 FROM products WHERE id = rule.scope_medicine_id)
    ), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.get_medication_safety_catalog(integer[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_medication_safety_catalog(integer[]) TO authenticated;

COMMIT;
