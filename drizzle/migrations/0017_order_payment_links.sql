ALTER TABLE public.orders
  ADD COLUMN payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','link_sent','paid','refunded')),
  ADD COLUMN paid_at timestamptz,
  ADD COLUMN payment_link_expires_at timestamptz;

CREATE TABLE public.order_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  token_hash text NOT NULL UNIQUE,
  amount_cents integer NOT NULL CHECK (amount_cents >= 50),
  fee_cents integer NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
  stripe_account_id text NOT NULL,
  stripe_checkout_session_id text UNIQUE,
  stripe_payment_intent_id text UNIQUE,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','refunded')),
  expires_at timestamptz NOT NULL,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_payments_restaurant_idx ON public.order_payments(restaurant_id, created_at DESC);
GRANT ALL ON public.order_payments TO service_role;
ALTER TABLE public.order_payments ENABLE ROW LEVEL SECURITY;
-- No policies: the secure link and Stripe references are read and written by server code only.
CREATE TRIGGER order_payments_set_updated_at BEFORE UPDATE ON public.order_payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.protect_order_payment_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.payment_status <> 'unpaid' OR NEW.paid_at IS NOT NULL OR NEW.payment_link_expires_at IS NOT NULL THEN
        RAISE EXCEPTION 'Payment status is set by confirmed payments only';
      END IF;
    ELSIF NEW.payment_status IS DISTINCT FROM OLD.payment_status OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
       OR NEW.payment_link_expires_at IS DISTINCT FROM OLD.payment_link_expires_at
       OR (OLD.payment_status IN ('link_sent','paid','refunded') AND NEW.total_cents IS DISTINCT FROM OLD.total_cents) THEN
      RAISE EXCEPTION 'Payment status is set by confirmed payments only';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER orders_protect_payment_fields BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.protect_order_payment_fields();

CREATE OR REPLACE FUNCTION public.notify_order_change()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE amount text := '$' || to_char(NEW.total_cents / 100.0, 'FM999990.00');
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'order.new',
      CASE WHEN NEW.order_type = 'delivery' THEN 'New delivery order' ELSE 'New pickup order' END,
      'Order ' || NEW.order_number || ' · ' || COALESCE(NULLIF(NEW.customer_name, ''), 'Guest') || ' · ' || amount, '/orders', false);
    RETURN NEW;
  END IF;
  IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'order.cancelled', 'Order cancelled',
      'Order ' || NEW.order_number || ' · ' || COALESCE(NULLIF(NEW.customer_name, ''), 'Guest'), '/orders', false);
  END IF;
  IF NEW.payment_status = 'paid' AND OLD.payment_status <> 'paid' THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'order.paid', 'Order paid online',
      'Order ' || NEW.order_number || ' · ' || COALESCE(NULLIF(NEW.customer_name, ''), 'Guest') || ' · ' || amount, '/orders', true);
  ELSIF NEW.payment_status = 'refunded' AND OLD.payment_status <> 'refunded' THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'order.refunded', 'Order payment refunded',
      'Order ' || NEW.order_number || ' · ' || amount, '/orders', true);
  END IF;
  RETURN NEW;
END $function$;