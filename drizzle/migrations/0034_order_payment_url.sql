ALTER TABLE public.order_payments
  ADD COLUMN IF NOT EXISTS payment_url text;
