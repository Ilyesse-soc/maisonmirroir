-- Ajoute les pays européens de la grille Mondial Relay fournie (prix TTC, un seul palier couvrant tous les poids).
-- Non destructif : ne touche que la ligne existante et n'ajoute que les pays absents, sans écraser la configuration de l'administratrice.
WITH seed(code, relay, home) AS (
  VALUES
    ('BE', 446, 1190), ('LU', 446, 1190), ('NL', 446, NULL),
    ('ES', 638, 1214), ('PT', 638, 1214), ('IT', 638, NULL),
    ('DE', 698, NULL), ('PL', 698, NULL)
), missing AS (
  SELECT s.*
  FROM seed s, mm_shipping_settings m
  WHERE m.id = 1
    AND jsonb_typeof(COALESCE(m.settings -> 'destinations', '[]'::jsonb)) = 'array'
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(COALESCE(m.settings -> 'destinations', '[]'::jsonb)) d
      WHERE d ->> 'countryCode' = s.code
    )
), added AS (
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'countryCode', code,
    'enabled', true,
    'contractConfirmed', true,
    'relayEnabled', true,
    'homeEnabled', home IS NOT NULL,
    'rates', jsonb_build_array(jsonb_build_object(
      'maxWeightGrams', 30000,
      'relayPriceCents', relay,
      'homePriceCents', home
    ))
  )), '[]'::jsonb) AS items
  FROM missing
)
UPDATE mm_shipping_settings m
SET settings = jsonb_set(
      m.settings,
      '{destinations}',
      COALESCE(m.settings -> 'destinations', '[]'::jsonb) || added.items
    ),
    updated_at = now()
FROM added
WHERE m.id = 1
  AND jsonb_typeof(COALESCE(m.settings -> 'destinations', '[]'::jsonb)) = 'array'
  AND jsonb_array_length(added.items) > 0;
