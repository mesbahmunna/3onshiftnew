DROP POLICY IF EXISTS "Anyone can read plan prices" ON public.subscription_plan_prices;
DROP POLICY IF EXISTS "Regional plan prices are publicly readable" ON public.regional_plan_prices;

REVOKE ALL PRIVILEGES ON TABLE public.subscription_plan_prices, public.regional_plan_prices FROM PUBLIC, anon, authenticated;
-- Table revocations do not remove earlier column-level grants.
REVOKE SELECT (environment, starter_cents, growth_cents, complete_cents, starter_stripe_price_id, growth_stripe_price_id, complete_stripe_price_id, updated_at, updated_by) ON public.subscription_plan_prices FROM PUBLIC, anon, authenticated;
REVOKE SELECT (region_code, currency, starter_cents, growth_cents, complete_cents, tax_label, updated_by, updated_at) ON public.regional_plan_prices FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.subscription_plan_prices, public.regional_plan_prices TO service_role;
ALTER TABLE public.subscription_plan_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regional_plan_prices ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.subscription_plan_prices IS 'Server-only pricing records. Public package amounts are returned by the existing pricing server functions; direct client access is denied.';
COMMENT ON TABLE public.regional_plan_prices IS 'Server-only regional pricing records. Public regional amounts are returned by the existing pricing server functions; editor identifiers are not exposed.';