-- Per-restaurant GoHighLevel (GHL) Voice AI & Sub-Account integration settings.
-- Service-role only: holds API key hash and outbound webhook signing secret.
CREATE TABLE public.restaurant_ghl_integrations (
  restaurant_id uuid PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  api_key_hash text UNIQUE,
  api_key_prefix text NOT NULL DEFAULT '',
  outbound_webhook_url text NOT NULL DEFAULT '',
  outbound_webhook_secret text NOT NULL DEFAULT '',
  send_twilio_sms boolean NOT NULL DEFAULT false,
  last_inbound_at timestamptz,
  last_outbound_at timestamptz,
  last_outbound_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.restaurant_ghl_integrations FROM public, anon, authenticated;
GRANT ALL ON public.restaurant_ghl_integrations TO service_role;
ALTER TABLE public.restaurant_ghl_integrations ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER restaurant_ghl_integrations_set_updated_at
  BEFORE UPDATE ON public.restaurant_ghl_integrations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
