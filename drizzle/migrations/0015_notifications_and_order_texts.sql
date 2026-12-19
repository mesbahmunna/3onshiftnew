CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  event_key text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  link text NOT NULL DEFAULT '/dashboard',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON public.notifications (user_id, restaurant_id, created_at DESC);
CREATE INDEX notifications_restaurant_idx ON public.notifications (restaurant_id);
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their own notifications" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Members mark their own notifications" ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE TABLE public.notification_preferences (
  user_id uuid NOT NULL,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  event_key text NOT NULL,
  in_app boolean NOT NULL DEFAULT true,
  email boolean NOT NULL DEFAULT false,
  sound boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, restaurant_id, event_key)
);
CREATE INDEX notification_preferences_restaurant_idx ON public.notification_preferences (restaurant_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_preferences TO authenticated;
GRANT ALL ON public.notification_preferences TO service_role;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members manage their own notification choices" ON public.notification_preferences
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.has_restaurant_role(restaurant_id, ARRAY['owner','staff']::public.app_role[]))
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.has_restaurant_role(restaurant_id, ARRAY['owner','staff']::public.app_role[]));

CREATE TABLE public.sms_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  kind text NOT NULL,
  to_number text NOT NULL DEFAULT '',
  from_number text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','not_sent')),
  detail text NOT NULL DEFAULT '',
  provider_sid text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, kind)
);
CREATE INDEX sms_messages_restaurant_idx ON public.sms_messages (restaurant_id, created_at DESC);
GRANT SELECT ON public.sms_messages TO authenticated;
GRANT ALL ON public.sms_messages TO service_role;
ALTER TABLE public.sms_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their restaurant texts" ON public.sms_messages
  FOR SELECT TO authenticated
  USING (public.has_restaurant_role(restaurant_id, ARRAY['owner','staff']::public.app_role[]));

ALTER TABLE public.restaurants ADD COLUMN sms_order_confirmation_enabled boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.notify_restaurant(_restaurant_id uuid, _event text, _title text, _body text, _link text, _owners_only boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_restaurant(uuid, text, text, text, text, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_restaurant(uuid, text, text, text, text, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_order_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE amount text := '$' || to_char(NEW.total_cents / 100.0, 'FM999990.00');
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'order.new',
      CASE WHEN NEW.order_type = 'delivery' THEN 'New delivery order' ELSE 'New pickup order' END,
      'Order ' || NEW.order_number || ' · ' || COALESCE(NULLIF(NEW.customer_name, ''), 'Guest') || ' · ' || amount, '/orders', false);
  ELSIF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'order.cancelled', 'Order cancelled',
      'Order ' || NEW.order_number || ' · ' || COALESCE(NULLIF(NEW.customer_name, ''), 'Guest'), '/orders', false);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER orders_notify AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.notify_order_change();

CREATE OR REPLACE FUNCTION public.notify_reservation_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  tz text;
  who text := COALESCE(NULLIF(NEW.customer_name, ''), 'Guest') || ' · ' || NEW.party_size || CASE WHEN NEW.party_size = 1 THEN ' guest' ELSE ' guests' END;
  at_text text;
BEGIN
  SELECT timezone INTO tz FROM public.restaurants WHERE id = NEW.restaurant_id;
  at_text := to_char(NEW.reservation_start AT TIME ZONE COALESCE(tz, 'Australia/Sydney'), 'Dy FMDD Mon, FMHH12:MI am');
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'pending' THEN
      PERFORM public.notify_restaurant(NEW.restaurant_id, 'reservation.request', 'Booking request to approve', who || ' · ' || at_text, '/reservations', false);
    ELSE
      PERFORM public.notify_restaurant(NEW.restaurant_id, 'reservation.new', 'New reservation', who || ' · ' || at_text, '/reservations', false);
    END IF;
  ELSIF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'reservation.cancelled', 'Reservation cancelled', who || ' · ' || at_text, '/reservations', false);
  ELSIF NEW.status = 'pending' AND OLD.status <> 'pending' THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'reservation.request', 'Booking request to approve', who || ' · ' || at_text, '/reservations', false);
  ELSIF NEW.status = OLD.status AND (NEW.reservation_start <> OLD.reservation_start OR NEW.party_size <> OLD.party_size) THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'reservation.changed', 'Reservation changed', who || ' · now ' || at_text, '/reservations', false);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reservations_notify AFTER INSERT OR UPDATE OF status, reservation_start, party_size ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.notify_reservation_change();

CREATE OR REPLACE FUNCTION public.notify_callback_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_restaurant(NEW.restaurant_id, 'call.callback', 'Callback requested',
    concat_ws(' · ', NULLIF(NEW.customer_name, ''), NULLIF(NEW.customer_phone, ''), NULLIF(left(NEW.reason, 80), '')), '/calls', false);
  RETURN NEW;
END $$;
CREATE TRIGGER callback_requests_notify AFTER INSERT ON public.callback_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_callback_request();

CREATE OR REPLACE FUNCTION public.notify_restaurant_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.ai_paused IS DISTINCT FROM OLD.ai_paused THEN
    PERFORM public.notify_restaurant(NEW.id, 'phone.ai_paused',
      CASE WHEN NEW.ai_paused THEN 'AI receptionist paused' ELSE 'AI receptionist resumed' END,
      CASE WHEN NEW.ai_paused THEN 'Calls are not being answered by the AI.' ELSE 'The AI is answering calls again.' END, '/receptionist', false);
  END IF;
  IF NEW.phone_number IS DISTINCT FROM OLD.phone_number THEN
    PERFORM public.notify_restaurant(NEW.id, 'phone.number_changed',
      CASE WHEN NEW.phone_number IS NULL THEN 'AI number removed' ELSE 'AI number assigned' END,
      COALESCE(NEW.phone_number, 'This restaurant no longer has an AI number.'), '/settings?tab=phone', true);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER restaurants_notify AFTER UPDATE OF ai_paused, phone_number ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.notify_restaurant_change();

CREATE OR REPLACE FUNCTION public.notify_payout_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE suffix text := CASE WHEN NEW.environment = 'live' THEN '' ELSE ' (test account)' END;
BEGIN
  IF NEW.payouts_enabled AND NEW.charges_enabled AND NOT (OLD.payouts_enabled AND OLD.charges_enabled) THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'payout.verified', 'Payout account verified', 'Stripe has verified your payout account' || suffix || '.', '/finance', true);
  ELSIF (cardinality(NEW.requirements_due) > 0 AND cardinality(OLD.requirements_due) = 0 AND OLD.details_submitted)
     OR (NEW.disabled_reason IS NOT NULL AND OLD.disabled_reason IS NULL AND OLD.details_submitted) THEN
    PERFORM public.notify_restaurant(NEW.restaurant_id, 'payout.needs_action', 'Stripe needs more details', 'Your payout account needs attention' || suffix || '.', '/settings?tab=payments', true);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER payout_accounts_notify AFTER UPDATE ON public.restaurant_payout_accounts
  FOR EACH ROW EXECUTE FUNCTION public.notify_payout_change();

CREATE OR REPLACE FUNCTION public.notify_team_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who text; rid uuid; uid uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN rid := OLD.restaurant_id; uid := OLD.user_id; ELSE rid := NEW.restaurant_id; uid := NEW.user_id; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.restaurants WHERE id = rid) THEN RETURN NULL; END IF;
  SELECT COALESCE(NULLIF(display_name, ''), 'A team member') INTO who FROM public.profiles WHERE id = uid;
  PERFORM public.notify_restaurant(rid, 'team.changed',
    CASE WHEN TG_OP = 'DELETE' THEN 'Team member removed' ELSE 'Team member added' END,
    COALESCE(who, 'A team member') || CASE WHEN TG_OP = 'DELETE' THEN ' no longer has access.' ELSE ' joined as ' || NEW.role::text || '.' END,
    '/settings', true);
  RETURN NULL;
END $$;
CREATE TRIGGER user_roles_notify AFTER INSERT OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.notify_team_change();

REVOKE EXECUTE ON FUNCTION public.notify_order_change(), public.notify_reservation_change(), public.notify_callback_request(), public.notify_restaurant_change(), public.notify_payout_change(), public.notify_team_change() FROM public, anon, authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;