REVOKE ALL ON public.call_recordings FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.call_recordings FROM authenticated;