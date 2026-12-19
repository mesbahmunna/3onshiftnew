ALTER TABLE public.restaurants
  ADD COLUMN call_recording_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN call_recording_retention_days integer NOT NULL DEFAULT 30
    CONSTRAINT restaurants_call_recording_retention_days_check CHECK (call_recording_retention_days IN (30, 90));

CREATE TABLE public.call_recordings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  provider_recording_id text NOT NULL UNIQUE,
  storage_path text,
  duration_seconds integer,
  status text NOT NULL DEFAULT 'saving' CONSTRAINT call_recordings_status_check CHECK (status IN ('saving', 'ready', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX call_recordings_call_id_idx ON public.call_recordings (call_id);
CREATE INDEX call_recordings_restaurant_id_idx ON public.call_recordings (restaurant_id, created_at DESC);
CREATE INDEX call_recordings_expires_at_idx ON public.call_recordings (expires_at);

GRANT SELECT ON public.call_recordings TO authenticated;
GRANT ALL ON public.call_recordings TO service_role;
ALTER TABLE public.call_recordings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view their call recordings" ON public.call_recordings
  FOR SELECT TO authenticated
  USING (restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE TRIGGER call_recordings_set_updated_at BEFORE UPDATE ON public.call_recordings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();