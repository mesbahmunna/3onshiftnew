ALTER TABLE public.restaurant_ghl_integrations
  ADD COLUMN IF NOT EXISTS web_widget_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS web_widget_script_url text NOT NULL DEFAULT 'https://widgets.leadconnectorhq.com/loader.js',
  ADD COLUMN IF NOT EXISTS web_channel_mode text NOT NULL DEFAULT 'ghl'
    CHECK (web_channel_mode IN ('ghl', 'native'));
