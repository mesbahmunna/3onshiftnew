DROP INDEX IF EXISTS public.calls_provider_call_id_unique;
CREATE UNIQUE INDEX calls_provider_call_id_unique ON public.calls (provider_call_id);