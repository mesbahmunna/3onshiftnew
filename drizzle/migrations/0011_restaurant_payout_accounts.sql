CREATE TABLE public.restaurant_payout_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('sandbox', 'live')),
  stripe_account_id text NOT NULL UNIQUE,
  details_submitted boolean NOT NULL DEFAULT false,
  charges_enabled boolean NOT NULL DEFAULT false,
  payouts_enabled boolean NOT NULL DEFAULT false,
  requirements_due text[] NOT NULL DEFAULT '{}',
  disabled_reason text,
  bank_last4 text,
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, environment)
);

GRANT SELECT ON public.restaurant_payout_accounts TO authenticated;
GRANT ALL ON public.restaurant_payout_accounts TO service_role;

ALTER TABLE public.restaurant_payout_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view their payout account"
  ON public.restaurant_payout_accounts FOR SELECT TO authenticated
  USING (restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE TRIGGER restaurant_payout_accounts_updated_at
  BEFORE UPDATE ON public.restaurant_payout_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();