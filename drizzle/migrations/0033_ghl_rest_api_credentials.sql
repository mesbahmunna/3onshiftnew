ALTER TABLE public.restaurant_ghl_integrations
  ADD COLUMN IF NOT EXISTS location_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS private_integration_token text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS private_token_prefix text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_sync_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_sync_error text;
