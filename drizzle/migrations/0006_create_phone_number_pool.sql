CREATE TABLE public.phone_number_pool (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number text NOT NULL UNIQUE CHECK (phone_number ~ '^\+61\d{9}$'),
  provider_sid text NOT NULL,
  restaurant_id uuid UNIQUE REFERENCES public.restaurants(id) ON DELETE SET NULL,
  assigned_at timestamptz,
  added_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.phone_number_pool TO service_role;
ALTER TABLE public.phone_number_pool ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: only server functions using the service role read or write the pool.