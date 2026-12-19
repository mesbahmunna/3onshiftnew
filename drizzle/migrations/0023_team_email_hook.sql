CREATE EXTENSION IF NOT EXISTS pg_net;

-- Where the database announces a team alert so it can be emailed. Service role only.
CREATE TABLE public.internal_hooks (
  name text PRIMARY KEY,
  url text NOT NULL,
  token text NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.internal_hooks FROM public, anon, authenticated;
GRANT ALL ON public.internal_hooks TO service_role;
ALTER TABLE public.internal_hooks ENABLE ROW LEVEL SECURITY;
INSERT INTO public.internal_hooks (name, url) VALUES ('team_email', 'https://3onshift.com/api/public/notifications/email');

CREATE OR REPLACE FUNCTION public.notify_restaurant_event(_restaurant_id uuid, _event text, _title text, _body text, _link text, _owners_only boolean, _record_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE hook record;
BEGIN
  BEGIN
    INSERT INTO public.notifications (restaurant_id, user_id, event_key, title, body, link)
    SELECT DISTINCT _restaurant_id, ur.user_id, _event, _title, COALESCE(_body, ''), _link
    FROM public.user_roles ur
    LEFT JOIN public.notification_preferences p
      ON p.user_id = ur.user_id AND p.restaurant_id = ur.restaurant_id AND p.event_key = _event
    WHERE ur.restaurant_id = _restaurant_id
      AND (NOT _owners_only OR ur.role = 'owner')
      AND COALESCE(p.in_app, true);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_restaurant failed for %: %', _event, SQLERRM;
  END;
  -- The email is sent by the app after this change is saved; a failure here must never undo the change.
  BEGIN
    SELECT url, token INTO hook FROM public.internal_hooks WHERE name = 'team_email';
    IF FOUND THEN
      PERFORM net.http_post(
        url := hook.url,
        body := jsonb_build_object('event_id', gen_random_uuid(), 'restaurant_id', _restaurant_id, 'event', _event,
          'title', _title, 'body', COALESCE(_body, ''), 'link', _link, 'owners_only', _owners_only, 'record_id', _record_id),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-token', hook.token),
        timeout_milliseconds := 20000);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'team email hook failed for %: %', _event, SQLERRM;
  END;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_restaurant_event(uuid, text, text, text, text, boolean, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_restaurant_event(uuid, text, text, text, text, boolean, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_restaurant(_restaurant_id uuid, _event text, _title text, _body text, _link text, _owners_only boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_restaurant_event(_restaurant_id, _event, _title, _body, _link, _owners_only, NULL);
END $$;

CREATE OR REPLACE FUNCTION public.notify_order_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE amount text := '$' || to_char(NEW.total_cents / 100.0, 'FM999990.00');
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'order.new',
      CASE WHEN NEW.order_type = 'delivery' THEN 'New delivery order' ELSE 'New pickup order' END,
      'Order ' || NEW.order_number || ' · ' || COALESCE(NULLIF(NEW.customer_name, ''), 'Guest') || ' · ' || amount, '/orders', false, NEW.id);
    RETURN NEW;
  END IF;
  IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'order.cancelled', 'Order cancelled',
      'Order ' || NEW.order_number || ' · ' || COALESCE(NULLIF(NEW.customer_name, ''), 'Guest'), '/orders', false, NEW.id);
  END IF;
  IF NEW.payment_status = 'paid' AND OLD.payment_status <> 'paid' THEN
    PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'order.paid', 'Order paid online',
      'Order ' || NEW.order_number || ' · ' || COALESCE(NULLIF(NEW.customer_name, ''), 'Guest') || ' · ' || amount, '/orders', true, NEW.id);
  ELSIF NEW.payment_status = 'refunded' AND OLD.payment_status <> 'refunded' THEN
    PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'order.refunded', 'Order payment refunded',
      'Order ' || NEW.order_number || ' · ' || amount, '/orders', true, NEW.id);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.notify_reservation_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE
  tz text;
  who text := COALESCE(NULLIF(NEW.customer_name, ''), 'Guest') || ' · ' || NEW.party_size || CASE WHEN NEW.party_size = 1 THEN ' guest' ELSE ' guests' END;
  at_text text;
BEGIN
  SELECT timezone INTO tz FROM public.restaurants WHERE id = NEW.restaurant_id;
  at_text := to_char(NEW.reservation_start AT TIME ZONE COALESCE(tz, 'Australia/Sydney'), 'Dy FMDD Mon, FMHH12:MI am');
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'pending' THEN
      PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'reservation.request', 'Booking request to approve', who || ' · ' || at_text, '/reservations', false, NEW.id);
    ELSE
      PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'reservation.new', 'New reservation', who || ' · ' || at_text, '/reservations', false, NEW.id);
    END IF;
  ELSIF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'reservation.cancelled', 'Reservation cancelled', who || ' · ' || at_text, '/reservations', false, NEW.id);
  ELSIF NEW.status = 'pending' AND OLD.status <> 'pending' THEN
    PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'reservation.request', 'Booking request to approve', who || ' · ' || at_text, '/reservations', false, NEW.id);
  ELSIF NEW.status = OLD.status AND (NEW.reservation_start <> OLD.reservation_start OR NEW.party_size <> OLD.party_size) THEN
    PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'reservation.changed', 'Reservation changed', who || ' · now ' || at_text, '/reservations', false, NEW.id);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.notify_callback_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.notify_restaurant_event(NEW.restaurant_id, 'call.callback', 'Callback requested',
    concat_ws(' · ', NULLIF(NEW.customer_name, ''), NULLIF(NEW.customer_phone, ''), NULLIF(left(NEW.reason, 80), '')), '/calls', false, NEW.id);
  RETURN NEW;
END $$;
