BEGIN;

ALTER TABLE mm_commerce_products
  ADD COLUMN reference_price_cents integer CHECK (reference_price_cents >= 0),
  ADD COLUMN reference_price_active boolean NOT NULL DEFAULT false,
  ADD COLUMN allow_promotion_stacking boolean NOT NULL DEFAULT true,
  ADD CONSTRAINT mm_commerce_reference_price_check CHECK (
    NOT reference_price_active OR
    (reference_price_cents IS NOT NULL AND reference_price_cents > price_cents)
  );

CREATE TABLE mm_commerce_price_history (
  id bigserial PRIMARY KEY,
  product_id text NOT NULL REFERENCES mm_commerce_products(product_id),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  reference_price_cents integer CHECK (reference_price_cents >= 0),
  reference_price_active boolean NOT NULL,
  allow_promotion_stacking boolean NOT NULL,
  reason text NOT NULL,
  reference_evidence text,
  admin_user_id text,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mm_commerce_price_history_product_time_idx
  ON mm_commerce_price_history(product_id, recorded_at);

INSERT INTO mm_commerce_price_history
  (product_id, price_cents, reference_price_cents, reference_price_active,
   allow_promotion_stacking, reason)
SELECT product_id, price_cents, NULL, false, true, 'Prix constaté à la migration'
FROM mm_commerce_products;

COMMIT;
