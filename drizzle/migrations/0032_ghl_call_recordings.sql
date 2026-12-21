ALTER TABLE public.call_recordings
  ADD COLUMN IF NOT EXISTS external_url text;

ALTER TABLE public.call_recordings
  DROP CONSTRAINT IF EXISTS call_recordings_external_url_https_check;

ALTER TABLE public.call_recordings
  ADD CONSTRAINT call_recordings_external_url_https_check
  CHECK (external_url IS NULL OR external_url ~* '^https://');
