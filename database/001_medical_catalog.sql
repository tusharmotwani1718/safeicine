BEGIN;
CREATE SCHEMA IF NOT EXISTS medical;
CREATE TABLE medical.ingredients (
 id integer PRIMARY KEY,
 name text NOT NULL,
 normalized_name text NOT NULL UNIQUE,
 ddinter_id text UNIQUE
);
CREATE TABLE medical.medicines (
 id integer PRIMARY KEY,
 name text NOT NULL,
 normalized_name text NOT NULL,
 manufacturer text,
 pack_size_label text,
 dosage_form text,
 is_discontinued boolean NOT NULL
);
CREATE TABLE medical.medicine_ingredients (
 medicine_id integer NOT NULL REFERENCES medical.medicines(id),
 ingredient_id integer REFERENCES medical.ingredients(id),
 composition_position smallint NOT NULL CHECK (composition_position IN (1,2)),
 raw_composition text NOT NULL,
 strength_value numeric CHECK (strength_value > 0),
 strength_unit text,
 basis_value numeric CHECK (basis_value > 0),
 basis_unit text,
 parse_status text NOT NULL CHECK (parse_status IN ('parsed','partial','unresolved')),
 PRIMARY KEY (medicine_id, composition_position),
 CHECK ((strength_value IS NULL) = (strength_unit IS NULL)),
 CHECK ((basis_value IS NULL) = (basis_unit IS NULL))
);
CREATE TABLE medical.drug_interactions (
 ingredient_a_id integer NOT NULL REFERENCES medical.ingredients(id),
 ingredient_b_id integer NOT NULL REFERENCES medical.ingredients(id),
 severity text NOT NULL CHECK (severity IN ('major','moderate','minor','unknown')),
 reason text,
 reason_source text,
 PRIMARY KEY (ingredient_a_id, ingredient_b_id),
 CHECK (ingredient_a_id < ingredient_b_id),
 CHECK (reason IS NULL OR reason_source IS NOT NULL)
);
CREATE TABLE medical.ingredient_dose_limits (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 ingredient_id integer NOT NULL REFERENCES medical.ingredients(id),
 max_amount numeric NOT NULL CHECK (max_amount > 0),
 unit text NOT NULL,
 period_hours numeric NOT NULL CHECK (period_hours > 0),
 route text NOT NULL,
 population text NOT NULL,
 conditions text NOT NULL,
 source text NOT NULL
);
REVOKE ALL ON SCHEMA medical FROM PUBLIC, anon, authenticated;
COMMIT;
