-- ---------- stripe_customers ----------
CREATE TABLE public.stripe_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  stripe_customer_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, environment),
  UNIQUE (environment, stripe_customer_id)
);
GRANT SELECT ON public.stripe_customers TO authenticated;
GRANT ALL ON public.stripe_customers TO service_role;
ALTER TABLE public.stripe_customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own Stripe customer"
  ON public.stripe_customers FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE TRIGGER stripe_customers_set_updated_at BEFORE UPDATE ON public.stripe_customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- restaurant_subscriptions ----------
CREATE TABLE public.restaurant_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_checkout_session_id text,
  plan_key text NOT NULL CHECK (plan_key IN ('starter','growth','complete')),
  price_lookup_key text NOT NULL,
  status text NOT NULL DEFAULT 'incomplete'
    CHECK (status IN ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  canceled_at timestamptz,
  scheduled_plan_key text CHECK (scheduled_plan_key IS NULL OR scheduled_plan_key IN ('starter','growth','complete')),
  scheduled_change_at timestamptz,
  latest_invoice_id text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX restaurant_subscriptions_stripe_subscription_key
  ON public.restaurant_subscriptions (stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;
CREATE UNIQUE INDEX restaurant_subscriptions_checkout_session_key
  ON public.restaurant_subscriptions (stripe_checkout_session_id) WHERE stripe_checkout_session_id IS NOT NULL;
-- One open subscription or started checkout per restaurant and environment.
CREATE UNIQUE INDEX restaurant_subscriptions_one_open
  ON public.restaurant_subscriptions (restaurant_id, environment)
  WHERE status IN ('incomplete','trialing','active','past_due','unpaid','paused');
CREATE INDEX restaurant_subscriptions_restaurant_idx
  ON public.restaurant_subscriptions (restaurant_id, environment, created_at DESC);
CREATE INDEX restaurant_subscriptions_customer_idx
  ON public.restaurant_subscriptions (stripe_customer_id);
CREATE INDEX restaurant_subscriptions_status_idx
  ON public.restaurant_subscriptions (environment, status);
GRANT SELECT ON public.restaurant_subscriptions TO authenticated;
GRANT ALL ON public.restaurant_subscriptions TO service_role;
ALTER TABLE public.restaurant_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners can view their restaurant subscription"
  ON public.restaurant_subscriptions FOR SELECT TO authenticated
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[]));
CREATE TRIGGER restaurant_subscriptions_set_updated_at BEFORE UPDATE ON public.restaurant_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- subscription_plan_prices ----------
CREATE TABLE public.subscription_plan_prices (
  environment text PRIMARY KEY CHECK (environment IN ('sandbox','live')),
  starter_cents integer NOT NULL,
  growth_cents integer NOT NULL,
  complete_cents integer NOT NULL,
  starter_stripe_price_id text,
  growth_stripe_price_id text,
  complete_stripe_price_id text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT subscription_plan_prices_bounds CHECK (
    starter_cents BETWEEN 1000 AND 100000
    AND growth_cents BETWEEN 1000 AND 100000
    AND complete_cents BETWEEN 1000 AND 100000),
  CONSTRAINT subscription_plan_prices_order CHECK (starter_cents <= growth_cents AND growth_cents <= complete_cents)
);
-- Amounts are public prices; Stripe IDs and the editing admin stay server-side.
GRANT SELECT (environment, starter_cents, growth_cents, complete_cents, updated_at)
  ON public.subscription_plan_prices TO anon, authenticated;
GRANT ALL ON public.subscription_plan_prices TO service_role;
ALTER TABLE public.subscription_plan_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read plan prices"
  ON public.subscription_plan_prices FOR SELECT TO anon, authenticated USING (true);
CREATE TRIGGER subscription_plan_prices_set_updated_at BEFORE UPDATE ON public.subscription_plan_prices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
INSERT INTO public.subscription_plan_prices (environment, starter_cents, growth_cents, complete_cents)
VALUES ('sandbox', 6000, 7500, 9900), ('live', 6000, 7500, 9900);

-- ---------- subscription_coupons ----------
CREATE TABLE public.subscription_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  code text NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,23}$'),
  stripe_coupon_id text,
  stripe_promotion_code_id text,
  discount_type text NOT NULL CHECK (discount_type IN ('percent','amount')),
  percent_off integer CHECK (percent_off BETWEEN 1 AND 100),
  amount_off_cents integer CHECK (amount_off_cents BETWEEN 100 AND 100000),
  duration text NOT NULL CHECK (duration IN ('once','repeating','forever')),
  duration_in_months integer CHECK (duration_in_months BETWEEN 1 AND 36),
  applies_to_plans text[] CHECK (applies_to_plans IS NULL OR applies_to_plans <@ ARRAY['starter','growth','complete']),
  max_redemptions integer CHECK (max_redemptions IS NULL OR max_redemptions >= 1),
  redemptions_used integer NOT NULL DEFAULT 0 CHECK (redemptions_used >= 0),
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (environment, code),
  CONSTRAINT subscription_coupons_discount CHECK (
    (discount_type = 'percent' AND percent_off IS NOT NULL AND amount_off_cents IS NULL)
    OR (discount_type = 'amount' AND amount_off_cents IS NOT NULL AND percent_off IS NULL)),
  CONSTRAINT subscription_coupons_duration CHECK ((duration = 'repeating') = (duration_in_months IS NOT NULL))
);
CREATE UNIQUE INDEX subscription_coupons_promotion_code_key
  ON public.subscription_coupons (environment, stripe_promotion_code_id) WHERE stripe_promotion_code_id IS NOT NULL;
GRANT ALL ON public.subscription_coupons TO service_role;
ALTER TABLE public.subscription_coupons ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER subscription_coupons_set_updated_at BEFORE UPDATE ON public.subscription_coupons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- admin_billing_notifications ----------
CREATE TABLE public.admin_billing_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  event_key text NOT NULL,
  restaurant_id uuid,
  stripe_event_id text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  read_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_billing_notifications_idempotency UNIQUE (environment, event_key, stripe_event_id)
);
CREATE INDEX admin_billing_notifications_recent_idx
  ON public.admin_billing_notifications (environment, is_read, created_at DESC);
CREATE INDEX admin_billing_notifications_restaurant_idx
  ON public.admin_billing_notifications (restaurant_id);
GRANT ALL ON public.admin_billing_notifications TO service_role;
ALTER TABLE public.admin_billing_notifications ENABLE ROW LEVEL SECURITY;

-- ---------- billing_email_deliveries ----------
CREATE TABLE public.billing_email_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  event_key text NOT NULL,
  audience text NOT NULL CHECK (audience IN ('owner','admin')),
  restaurant_id uuid,
  recipient_email text NOT NULL,
  stripe_event_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','skipped')),
  detail text NOT NULL DEFAULT '',
  provider_message_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  CONSTRAINT billing_email_deliveries_idempotency UNIQUE (environment, event_key, stripe_event_id, recipient_email)
);
CREATE INDEX billing_email_deliveries_recent_idx
  ON public.billing_email_deliveries (environment, created_at DESC);
CREATE INDEX billing_email_deliveries_restaurant_idx
  ON public.billing_email_deliveries (restaurant_id);
GRANT ALL ON public.billing_email_deliveries TO service_role;
ALTER TABLE public.billing_email_deliveries ENABLE ROW LEVEL SECURITY;

-- ---------- platform_settings ----------
ALTER TABLE public.platform_settings
  ADD COLUMN billing_notification_email text
    CHECK (billing_notification_email IS NULL OR billing_notification_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  ADD COLUMN billing_notification_events jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN subscription_enforcement_enabled boolean NOT NULL DEFAULT false;