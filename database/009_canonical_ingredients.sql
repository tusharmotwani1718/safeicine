BEGIN;

-- Keep the existing DDInter-linked row whenever a synonym has a separate ID.
-- All references and the original product composition text survive the merge.
LOCK TABLE medical.ingredients, medical.medicine_ingredients,
  medical.drug_interactions, medical.ingredient_dose_limits IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE medical.ingredient_aliases (
  normalized_name text PRIMARY KEY,
  ingredient_id integer NOT NULL REFERENCES medical.ingredients(id),
  retired_ingredient_id integer UNIQUE,
  source text NOT NULL
);

CREATE TEMP TABLE ingredient_names (
  preferred text PRIMARY KEY,
  display_name text NOT NULL,
  alias text NOT NULL,
  source text NOT NULL
) ON COMMIT DROP;

INSERT INTO ingredient_names VALUES
  ('paracetamol', 'Paracetamol', 'acetaminophen', 'https://medlineplus.gov/druginfo/meds/a681004.html'),
  ('aspirin', 'Aspirin', 'acetylsalicylic acid', 'https://medlineplus.gov/ency/article/002542.htm'),
  ('amoxicillin', 'Amoxicillin', 'amoxycillin', 'https://pubchem.ncbi.nlm.nih.gov/compound/amoxicillin'),
  ('aluminium hydroxide', 'Aluminium hydroxide', 'aluminum hydroxide', 'https://pubchem.ncbi.nlm.nih.gov/substance/481106878');

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM ingredient_names AS rule
    JOIN medical.ingredients AS preferred ON preferred.normalized_name = rule.preferred
    JOIN medical.ingredients AS alias ON alias.normalized_name = rule.alias
    WHERE preferred.ddinter_id IS NOT NULL AND alias.ddinter_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Equivalent names have separate DDInter IDs. Resolve those source identities before merging.';
  END IF;
END
$$;

CREATE TEMP TABLE ingredient_identity ON COMMIT DROP AS
SELECT rule.*,
       CASE WHEN alias.ddinter_id IS NOT NULL OR preferred.id IS NULL THEN alias.id ELSE preferred.id END AS keep_id,
       CASE WHEN alias.ddinter_id IS NOT NULL OR preferred.id IS NULL THEN preferred.id ELSE alias.id END AS retire_id
FROM ingredient_names AS rule
LEFT JOIN medical.ingredients AS preferred ON preferred.normalized_name = rule.preferred
LEFT JOIN medical.ingredients AS alias ON alias.normalized_name = rule.alias
WHERE preferred.id IS NOT NULL OR alias.id IS NOT NULL;

CREATE TEMP TABLE remapped_interactions ON COMMIT DROP AS
SELECT interaction.ingredient_a_id AS old_a, interaction.ingredient_b_id AS old_b,
       least(coalesce(a.keep_id, interaction.ingredient_a_id),
             coalesce(b.keep_id, interaction.ingredient_b_id)) AS new_a,
       greatest(coalesce(a.keep_id, interaction.ingredient_a_id),
                coalesce(b.keep_id, interaction.ingredient_b_id)) AS new_b
FROM medical.drug_interactions AS interaction
LEFT JOIN ingredient_identity AS a ON a.retire_id = interaction.ingredient_a_id
LEFT JOIN ingredient_identity AS b ON b.retire_id = interaction.ingredient_b_id
WHERE a.retire_id IS NOT NULL OR b.retire_id IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM remapped_interactions WHERE new_a = new_b)
    OR EXISTS (
      SELECT 1 FROM remapped_interactions GROUP BY new_a, new_b HAVING count(*) > 1
    )
    OR EXISTS (
      SELECT 1 FROM remapped_interactions AS pending
      JOIN medical.drug_interactions AS existing
        ON (existing.ingredient_a_id, existing.ingredient_b_id) = (pending.new_a, pending.new_b)
    )
  THEN
    RAISE EXCEPTION 'Alias merge would combine interaction records. Review severity and provenance before merging.';
  END IF;
END
$$;

UPDATE medical.medicine_ingredients AS composition
SET ingredient_id = identity.keep_id
FROM ingredient_identity AS identity
WHERE composition.ingredient_id = identity.retire_id;

UPDATE medical.ingredient_dose_limits AS rule
SET ingredient_id = identity.keep_id
FROM ingredient_identity AS identity
WHERE rule.ingredient_id = identity.retire_id;

UPDATE medical.drug_interactions AS interaction
SET ingredient_a_id = pending.new_a, ingredient_b_id = pending.new_b
FROM remapped_interactions AS pending
WHERE (interaction.ingredient_a_id, interaction.ingredient_b_id) = (pending.old_a, pending.old_b);

DELETE FROM medical.ingredients AS ingredient
USING ingredient_identity AS identity
WHERE ingredient.id = identity.retire_id;

UPDATE medical.ingredients AS ingredient
SET name = identity.display_name, normalized_name = identity.preferred
FROM ingredient_identity AS identity
WHERE ingredient.id = identity.keep_id;

INSERT INTO medical.ingredient_aliases (normalized_name, ingredient_id, retired_ingredient_id, source)
SELECT alias, keep_id, retire_id, source FROM ingredient_identity;

COMMIT;
