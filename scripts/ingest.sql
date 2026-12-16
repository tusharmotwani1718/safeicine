\set ON_ERROR_STOP on
BEGIN;
\copy medical.ingredients(id,name,normalized_name,ddinter_id) FROM 'datasets/normalized/ingredients.csv' WITH (FORMAT csv, HEADER true)
\copy medical.medicines(id,name,normalized_name,manufacturer,pack_size_label,dosage_form,is_discontinued) FROM 'datasets/normalized/medicines.csv' WITH (FORMAT csv, HEADER true)
\copy medical.medicine_ingredients(medicine_id,ingredient_id,composition_position,raw_composition,strength_value,strength_unit,basis_value,basis_unit,parse_status) FROM 'datasets/normalized/medicine_ingredients.csv' WITH (FORMAT csv, HEADER true)
\copy medical.drug_interactions(ingredient_a_id,ingredient_b_id,severity) FROM 'datasets/normalized/drug_interactions.csv' WITH (FORMAT csv, HEADER true)
COMMIT;
