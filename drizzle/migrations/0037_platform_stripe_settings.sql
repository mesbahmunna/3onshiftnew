ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS stripe_sandbox_api_key text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS stripe_live_api_key text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payments_sandbox_webhook_secret text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payments_live_webhook_secret text NOT NULL DEFAULT '';
