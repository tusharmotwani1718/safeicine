BEGIN;

-- Keep product modifiers such as Plus and Duo in the key. Compare release
-- and dosage-form terms separately so different presentations are findable.
CREATE FUNCTION medical.medicine_brand_key(name text)
RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT btrim(regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          lower(normalize(name, NFKC)),
          '^\s*rx\s*[:.]\s*', '', 'i'
        ),
        '\m[0-9]+(\.[0-9]+)?\s*(mg|mcg|[µμu]g|g|gm|iu|ml)\M(\s*/\s*([0-9]+(\.[0-9]+)?\s*)?ml\M)?|\m[0-9]+(\.[0-9]+)?\M',
        ' ', 'g'
      ),
      '\m(extended[ -]release|sustained[ -]release|prolonged[ -]release|controlled[ -]release|modified[ -]release|delayed[ -]release|immediate[ -]release|enteric[ -]coated|oral|dry|tablets?|tabs?|capsules?|caps?|syrups?|suspensions?|solutions?|injections?|inj|vials?|ampoules?|drops?|creams?|ointments?|gels?|powders?|sachets?|inhalers?|sprays?|patches?|suppositor(y|ies)|er|xr|sr|cr|mr|dr|ir|ec|dt|dispersible)\M',
      ' ', 'g'
    ),
    '[^[:alnum:]]+', ' ', 'g'
  ));
$$;

REVOKE ALL ON FUNCTION medical.medicine_brand_key(text) FROM PUBLIC, anon, authenticated;

CREATE INDEX medicine_brand_key_idx
  ON medical.medicines (medical.medicine_brand_key(normalized_name));

CREATE INDEX medicine_brand_key_trgm_idx
  ON medical.medicines USING gin (medical.medicine_brand_key(normalized_name) extensions.gin_trgm_ops);

-- Expose a bounded catalog projection while keeping the medical schema private.
CREATE FUNCTION public.search_prescription_medicines(p_name text)
RETURNS TABLE (
  id integer,
  name text,
  normalized_name text,
  brand_key text,
  manufacturer text,
  pack_size_label text,
  dosage_form text,
  is_discontinued boolean,
  name_match text,
  name_similarity real,
  ingredients jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH query AS MATERIALIZED (
    SELECT normalized, brand,
           length(regexp_replace(brand, '[^[:alpha:]]', '', 'g')) >= 3 AS can_fuzzy
    FROM (
      SELECT
        btrim(regexp_replace(lower(normalize(p_name, NFKC)), '[[:space:]]+', ' ', 'g')) AS normalized,
        medical.medicine_brand_key(p_name) AS brand
      WHERE (SELECT auth.uid()) IS NOT NULL AND length(p_name) BETWEEN 1 AND 500
    ) AS input
    WHERE length(regexp_replace(brand, '[^[:alpha:]]', '', 'g')) >= 2
  ),
  -- Keep the three index lookups separate. An OR across expressions in a join
  -- can make PostgreSQL recalculate the brand key for the whole catalog.
  candidate_ids AS MATERIALIZED (
    SELECT exact.id
    FROM query AS q
    CROSS JOIN LATERAL (
      SELECT m.id FROM medical.medicines AS m
      WHERE m.normalized_name = q.normalized
      ORDER BY m.is_discontinued, m.id
      LIMIT 100
    ) AS exact
    UNION
    SELECT normalized.id
    FROM query AS q
    CROSS JOIN LATERAL (
      SELECT m.id FROM medical.medicines AS m
      WHERE medical.medicine_brand_key(m.normalized_name) = q.brand
      ORDER BY extensions.similarity(q.normalized, m.normalized_name) DESC,
               m.is_discontinued, m.id
      LIMIT 100
    ) AS normalized
    UNION
    SELECT fuzzy.id
    FROM query AS q
    CROSS JOIN LATERAL (
      SELECT m.id FROM medical.medicines AS m
      WHERE q.can_fuzzy
        AND medical.medicine_brand_key(m.normalized_name) OPERATOR(extensions.%) q.brand
      ORDER BY extensions.similarity(q.brand, medical.medicine_brand_key(m.normalized_name)) DESC,
               extensions.similarity(q.normalized, m.normalized_name) DESC,
               m.is_discontinued, m.id
      LIMIT 100
    ) AS fuzzy
    UNION
    SELECT fuzzy_name.id
    FROM query AS q
    CROSS JOIN LATERAL (
      SELECT m.id FROM medical.medicines AS m
      WHERE q.can_fuzzy AND m.normalized_name OPERATOR(extensions.%) q.normalized
      ORDER BY extensions.similarity(q.normalized, m.normalized_name) DESC,
               m.is_discontinued, m.id
      LIMIT 100
    ) AS fuzzy_name
  ),
  candidates AS MATERIALIZED (
    SELECT m.*, medical.medicine_brand_key(m.normalized_name) AS family,
      CASE
        WHEN m.normalized_name = q.normalized THEN 'exact'
        WHEN medical.medicine_brand_key(m.normalized_name) = q.brand THEN 'normalized'
        ELSE 'fuzzy'
      END AS match_type,
      greatest(
        extensions.similarity(q.normalized, m.normalized_name),
        extensions.similarity(q.brand, medical.medicine_brand_key(m.normalized_name))
      ) AS similarity
    FROM candidate_ids AS ids
    JOIN medical.medicines AS m ON m.id = ids.id
    CROSS JOIN query AS q
    ORDER BY
      (m.normalized_name = q.normalized) DESC,
      (medical.medicine_brand_key(m.normalized_name) = q.brand) DESC,
      similarity DESC,
      m.is_discontinued,
      m.id
    LIMIT 100
  )
  SELECT c.id, c.name, c.normalized_name, c.family, c.manufacturer, c.pack_size_label,
         c.dosage_form, c.is_discontinued, c.match_type, c.similarity,
         coalesce(composition.ingredients, '[]'::jsonb)
  FROM candidates AS c
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object(
      'id', i.id,
      'name', i.name,
      'raw_composition', mi.raw_composition,
      'strength_value', mi.strength_value,
      'strength_unit', mi.strength_unit,
      'basis_value', mi.basis_value,
      'basis_unit', mi.basis_unit,
      'parse_status', mi.parse_status
    ) ORDER BY mi.composition_position) AS ingredients
    FROM medical.medicine_ingredients AS mi
    LEFT JOIN medical.ingredients AS i ON i.id = mi.ingredient_id
    WHERE mi.medicine_id = c.id
  ) AS composition ON true;
$$;

REVOKE ALL ON FUNCTION public.search_prescription_medicines(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_prescription_medicines(text) TO authenticated;

COMMIT;
