CREATE TABLE public.regional_plan_prices (
  region_code text PRIMARY KEY CHECK (region_code IN ('au', 'nz', 'in', 'us', 'uk', 'ca')),
  currency text NOT NULL,
  starter_cents integer NOT NULL CHECK (starter_cents > 0),
  growth_cents integer NOT NULL CHECK (growth_cents > 0),
  complete_cents integer NOT NULL CHECK (complete_cents > 0),
  tax_label text NOT NULL,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON TABLE public.regional_plan_prices TO anon, authenticated;
GRANT ALL ON TABLE public.regional_plan_prices TO service_role;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.regional_plan_prices FROM PUBLIC, anon, authenticated;

ALTER TABLE public.regional_plan_prices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Regional plan prices are publicly readable"
  ON public.regional_plan_prices
  FOR SELECT
  TO anon, authenticated
  USING (true);

COMMENT ON COLUMN public.regional_plan_prices.updated_by IS 'User UUID recorded by trusted service-role writes; intentionally no foreign key to managed auth tables.';