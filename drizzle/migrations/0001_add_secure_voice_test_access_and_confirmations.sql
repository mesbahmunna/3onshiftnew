CREATE TABLE public.voice_access_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  call_id UUID REFERENCES public.calls(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT INSERT ON public.voice_access_tokens TO authenticated;
GRANT ALL ON public.voice_access_tokens TO service_role;
ALTER TABLE public.voice_access_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can create their own voice access" ON public.voice_access_tokens FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()) AND restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE TABLE public.voice_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  call_id UUID REFERENCES public.calls(id) ON DELETE CASCADE,
  operation_type TEXT NOT NULL CHECK (operation_type IN ('order', 'reservation', 'callback')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'cancelled', 'unknown')),
  version INTEGER NOT NULL DEFAULT 1,
  payload JSONB NOT NULL,
  caller_confirmed BOOLEAN NOT NULL DEFAULT false,
  result_id UUID,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.voice_operations TO authenticated;
GRANT ALL ON public.voice_operations TO service_role;
ALTER TABLE public.voice_operations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view voice operation outcomes" ON public.voice_operations FOR SELECT TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE TRIGGER voice_operations_set_updated_at BEFORE UPDATE ON public.voice_operations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX voice_access_tokens_restaurant_idx ON public.voice_access_tokens(restaurant_id);
CREATE INDEX voice_access_tokens_call_idx ON public.voice_access_tokens(call_id);
CREATE INDEX voice_access_tokens_expiry_idx ON public.voice_access_tokens(expires_at);
CREATE INDEX voice_operations_restaurant_created_idx ON public.voice_operations(restaurant_id, created_at DESC);
CREATE INDEX voice_operations_call_idx ON public.voice_operations(call_id);

ALTER TABLE public.calls ADD COLUMN access_source TEXT NOT NULL DEFAULT 'browser';
ALTER TABLE public.calls ADD COLUMN usage_seconds NUMERIC(10,2);