BEGIN;

ALTER TABLE medical.ingredient_dose_limits
  ADD COLUMN rule_key text UNIQUE,
  ADD COLUMN scope_medicine_id integer REFERENCES medical.medicines(id),
  ADD COLUMN source_section text;

-- A product label reference. It applies only when this formulation is present
-- and the patient fits the stated scope.
DO $$
DECLARE
  paracetamol_id integer;
  crocin_id integer;
BEGIN
  SELECT id INTO STRICT paracetamol_id
  FROM medical.ingredients WHERE normalized_name = 'paracetamol';

  SELECT medicine.id INTO STRICT crocin_id
  FROM medical.medicines AS medicine
  JOIN medical.medicine_ingredients AS composition
    ON composition.medicine_id = medicine.id
  WHERE medicine.normalized_name = 'crocin advance tablet'
    AND composition.ingredient_id = paracetamol_id
    AND composition.strength_value = 500
    AND composition.strength_unit = 'mg'
    AND composition.basis_value = 1
    AND composition.basis_unit = 'tablet'
    AND NOT EXISTS (
      SELECT 1 FROM medical.medicine_ingredients AS other
      WHERE other.medicine_id = medicine.id
        AND other.composition_position <> composition.composition_position
    );

  INSERT INTO medical.ingredient_dose_limits (
    rule_key, ingredient_id, scope_medicine_id, max_amount, unit, period_hours,
    route, population, conditions, source, source_section
  ) VALUES (
    'crocin-advance-adult-oral-paracetamol-24h', paracetamol_id, crocin_id, 4000, 'mg', 24,
    'oral', 'adults',
    'Crocin Advance 500 mg tablet label reference. Compare known total paracetamol exposure only when applicable. The label warns against taking other paracetamol products and calls for medical advice in liver or kidney problems. A lower personal limit or unresolved applicability requires review.',
    'https://www.crocin.com/content/dam/cf-consumer-healthcare/panadol/en_in/adult/productshots/pdfs/Crocin-advance-Product-Info.pdf#page=1',
    'Sections 5 and 7, page 1'
  );
END
$$;

-- Match by canonical ingredient names. Keep the imported DDInter severity.
DO $$
DECLARE
  item record;
  first_id integer;
  second_id integer;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      (
        'apixaban', 'ibuprofen',
        'Ibuprofen can increase the risk of bleeding when taken with apixaban.',
        'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=10'
      ),
      (
        'apixaban', 'rifampicin',
        'Rifampicin can lower apixaban levels and reduce its blood-thinning effect.',
        'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=9'
      )
    ) AS reasons(first_name, second_name, explanation, label_url)
  LOOP
    SELECT id INTO STRICT first_id
    FROM medical.ingredients WHERE normalized_name = item.first_name;
    SELECT id INTO STRICT second_id
    FROM medical.ingredients WHERE normalized_name = item.second_name;

    IF NOT EXISTS (
      SELECT 1 FROM medical.drug_interactions
      WHERE ingredient_a_id = least(first_id, second_id)
        AND ingredient_b_id = greatest(first_id, second_id)
    ) THEN
      RAISE EXCEPTION 'Missing imported interaction for % and %', item.first_name, item.second_name;
    END IF;

    UPDATE medical.drug_interactions
    SET reason = item.explanation, reason_source = item.label_url
    WHERE ingredient_a_id = least(first_id, second_id)
      AND ingredient_b_id = greatest(first_id, second_id)
      AND reason IS NULL;
  END LOOP;
END
$$;

COMMIT;
