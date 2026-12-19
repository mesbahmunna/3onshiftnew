CREATE TYPE public.app_role AS ENUM ('owner', 'staff');
CREATE TYPE public.order_type AS ENUM ('pickup', 'delivery');
CREATE TYPE public.order_status AS ENUM ('new', 'accepted', 'preparing', 'ready', 'completed', 'cancelled');
CREATE TYPE public.reservation_status AS ENUM ('confirmed', 'arrived', 'completed', 'cancelled');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT '',
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.restaurants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  notification_email TEXT NOT NULL,
  address_line1 TEXT NOT NULL DEFAULT '',
  suburb TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'VIC',
  postcode TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Australia/Melbourne',
  description TEXT NOT NULL DEFAULT '',
  cuisine_type TEXT NOT NULL DEFAULT '',
  pickup_enabled BOOLEAN NOT NULL DEFAULT true,
  delivery_enabled BOOLEAN NOT NULL DEFAULT false,
  reservations_enabled BOOLEAN NOT NULL DEFAULT true,
  ai_paused BOOLEAN NOT NULL DEFAULT false,
  is_live BOOLEAN NOT NULL DEFAULT false,
  onboarding_step INTEGER NOT NULL DEFAULT 1,
  receptionist_name TEXT NOT NULL DEFAULT 'DineLine',
  greeting TEXT NOT NULL DEFAULT '',
  transfer_phone TEXT NOT NULL DEFAULT '',
  voice TEXT NOT NULL DEFAULT 'default',
  common_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  allergen_policy TEXT NOT NULL DEFAULT 'Please speak with our staff about allergies. I can take a note, but I cannot guarantee an item is allergen-free.',
  pickup_preparation_minutes INTEGER NOT NULL DEFAULT 20,
  pickup_notice_minutes INTEGER NOT NULL DEFAULT 15,
  scheduled_pickup BOOLEAN NOT NULL DEFAULT true,
  delivery_minimum_cents INTEGER NOT NULL DEFAULT 0,
  delivery_fee_cents INTEGER NOT NULL DEFAULT 0,
  delivery_eta_minutes INTEGER NOT NULL DEFAULT 45,
  max_delivery_distance_km NUMERIC(6,2),
  reservation_max_party_size INTEGER NOT NULL DEFAULT 8,
  reservation_slot_minutes INTEGER NOT NULL DEFAULT 90,
  reservation_capacity INTEGER NOT NULL DEFAULT 20,
  reservation_advance_days INTEGER NOT NULL DEFAULT 60,
  phone_number TEXT,
  phone_number_sid TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.restaurants TO authenticated;
GRANT ALL ON public.restaurants TO service_role;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, restaurant_id, role)
);
GRANT SELECT, INSERT, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.user_restaurant_ids()
RETURNS SETOF UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT restaurant_id FROM public.user_roles WHERE user_id = (SELECT auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.user_restaurant_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_restaurant_ids() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.has_restaurant_role(_restaurant_id UUID, _roles public.app_role[])
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = (SELECT auth.uid())
      AND restaurant_id = _restaurant_id
      AND role = ANY(_roles)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_restaurant_role(UUID, public.app_role[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_restaurant_role(UUID, public.app_role[]) TO authenticated, service_role;

CREATE POLICY "Users can view their own profile and restaurant teammates"
ON public.profiles FOR SELECT TO authenticated
USING (
  id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.user_roles teammate
    WHERE teammate.user_id = profiles.id
      AND teammate.restaurant_id IN (SELECT public.user_restaurant_ids())
  )
);
CREATE POLICY "Users can create their own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY "Members can view their restaurants"
ON public.restaurants FOR SELECT TO authenticated
USING (id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Owners can update restaurant settings"
ON public.restaurants FOR UPDATE TO authenticated
USING ((SELECT public.has_restaurant_role(id, ARRAY['owner']::public.app_role[])))
WITH CHECK ((SELECT public.has_restaurant_role(id, ARRAY['owner']::public.app_role[])));

CREATE POLICY "Members can view roles in their restaurants"
ON public.user_roles FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'staff']::public.app_role[]))
);
CREATE POLICY "Owners can add staff roles"
ON public.user_roles FOR INSERT TO authenticated
WITH CHECK (
  role = 'staff'
  AND (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[]))
);
CREATE POLICY "Owners can remove staff roles"
ON public.user_roles FOR DELETE TO authenticated
USING (
  role = 'staff'
  AND (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[]))
);

CREATE TABLE public.opening_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  is_closed BOOLEAN NOT NULL DEFAULT false,
  open_time TIME,
  close_time TIME,
  second_open_time TIME,
  second_close_time TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, day_of_week)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.opening_hours TO authenticated;
GRANT ALL ON public.opening_hours TO service_role;
ALTER TABLE public.opening_hours ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view opening hours" ON public.opening_hours FOR SELECT TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Owners can add opening hours" ON public.opening_hours FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])));
CREATE POLICY "Owners can update opening hours" ON public.opening_hours FOR UPDATE TO authenticated
USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])))
WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])));
CREATE POLICY "Owners can delete opening hours" ON public.opening_hours FOR DELETE TO authenticated
USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])));

CREATE TABLE public.menu_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_sections TO authenticated;
GRANT ALL ON public.menu_sections TO service_role;
ALTER TABLE public.menu_sections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view menu sections" ON public.menu_sections FOR SELECT TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can add menu sections" ON public.menu_sections FOR INSERT TO authenticated
WITH CHECK (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can update menu sections" ON public.menu_sections FOR UPDATE TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids())) WITH CHECK (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can delete menu sections" ON public.menu_sections FOR DELETE TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE TABLE public.menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES public.menu_sections(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  available BOOLEAN NOT NULL DEFAULT true,
  sold_out BOOLEAN NOT NULL DEFAULT false,
  dietary_labels TEXT[] NOT NULL DEFAULT '{}',
  allergen_notes TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_items TO authenticated;
GRANT ALL ON public.menu_items TO service_role;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view menu items" ON public.menu_items FOR SELECT TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can add menu items" ON public.menu_items FOR INSERT TO authenticated
WITH CHECK (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can update menu items" ON public.menu_items FOR UPDATE TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids())) WITH CHECK (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can delete menu items" ON public.menu_items FOR DELETE TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE TABLE public.menu_option_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  required BOOLEAN NOT NULL DEFAULT false,
  minimum_choices INTEGER NOT NULL DEFAULT 0,
  maximum_choices INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_option_groups TO authenticated;
GRANT ALL ON public.menu_option_groups TO service_role;
ALTER TABLE public.menu_option_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view option groups" ON public.menu_option_groups FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.menu_items item WHERE item.id = menu_item_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())));
CREATE POLICY "Members can add option groups" ON public.menu_option_groups FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.menu_items item WHERE item.id = menu_item_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())));
CREATE POLICY "Members can update option groups" ON public.menu_option_groups FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.menu_items item WHERE item.id = menu_item_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())))
WITH CHECK (EXISTS (SELECT 1 FROM public.menu_items item WHERE item.id = menu_item_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())));
CREATE POLICY "Members can delete option groups" ON public.menu_option_groups FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.menu_items item WHERE item.id = menu_item_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())));

CREATE TABLE public.menu_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  option_group_id UUID NOT NULL REFERENCES public.menu_option_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_delta_cents INTEGER NOT NULL DEFAULT 0,
  available BOOLEAN NOT NULL DEFAULT true,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_options TO authenticated;
GRANT ALL ON public.menu_options TO service_role;
ALTER TABLE public.menu_options ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view menu options" ON public.menu_options FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.menu_option_groups option_group
  JOIN public.menu_items item ON item.id = option_group.menu_item_id
  WHERE option_group.id = option_group_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())
));
CREATE POLICY "Members can add menu options" ON public.menu_options FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.menu_option_groups option_group
  JOIN public.menu_items item ON item.id = option_group.menu_item_id
  WHERE option_group.id = option_group_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())
));
CREATE POLICY "Members can update menu options" ON public.menu_options FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.menu_option_groups option_group
  JOIN public.menu_items item ON item.id = option_group.menu_item_id
  WHERE option_group.id = option_group_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())
)) WITH CHECK (EXISTS (
  SELECT 1 FROM public.menu_option_groups option_group
  JOIN public.menu_items item ON item.id = option_group.menu_item_id
  WHERE option_group.id = option_group_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())
));
CREATE POLICY "Members can delete menu options" ON public.menu_options FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.menu_option_groups option_group
  JOIN public.menu_items item ON item.id = option_group.menu_item_id
  WHERE option_group.id = option_group_id AND item.restaurant_id IN (SELECT public.user_restaurant_ids())
));

CREATE TABLE public.delivery_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  postcode TEXT NOT NULL,
  suburb TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, postcode)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.delivery_areas TO authenticated;
GRANT ALL ON public.delivery_areas TO service_role;
ALTER TABLE public.delivery_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view delivery areas" ON public.delivery_areas FOR SELECT TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Owners can add delivery areas" ON public.delivery_areas FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])));
CREATE POLICY "Owners can update delivery areas" ON public.delivery_areas FOR UPDATE TO authenticated
USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])))
WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])));
CREATE POLICY "Owners can delete delivery areas" ON public.delivery_areas FOR DELETE TO authenticated
USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])));

CREATE TABLE public.calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  provider_call_id TEXT,
  direction TEXT NOT NULL DEFAULT 'inbound',
  customer_phone TEXT,
  purpose TEXT,
  outcome TEXT NOT NULL DEFAULT 'in_progress',
  transcript TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  error_message TEXT,
  run_id TEXT,
  session_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.calls TO authenticated;
GRANT ALL ON public.calls TO service_role;
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view call history" ON public.calls FOR SELECT TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  call_id UUID REFERENCES public.calls(id) ON DELETE SET NULL,
  order_number TEXT NOT NULL DEFAULT ('DL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  order_type public.order_type NOT NULL,
  status public.order_status NOT NULL DEFAULT 'new',
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  requested_at TIMESTAMPTZ,
  delivery_address TEXT,
  delivery_suburb TEXT,
  delivery_postcode TEXT,
  notes TEXT NOT NULL DEFAULT '',
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  delivery_fee_cents INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_cents >= 0),
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  source TEXT NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'test', 'manual')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, order_number)
);
GRANT SELECT, INSERT, UPDATE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view orders" ON public.orders FOR SELECT TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can create test orders" ON public.orders FOR INSERT TO authenticated
WITH CHECK (source IN ('test', 'manual') AND restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can update orders" ON public.orders FOR UPDATE TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids())) WITH CHECK (restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE TABLE public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  line_total_cents INTEGER NOT NULL CHECK (line_total_cents >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view order items" ON public.order_items FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders parent_order WHERE parent_order.id = order_id AND parent_order.restaurant_id IN (SELECT public.user_restaurant_ids())));
CREATE POLICY "Members can add order items" ON public.order_items FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.orders parent_order WHERE parent_order.id = order_id AND parent_order.source IN ('test', 'manual') AND parent_order.restaurant_id IN (SELECT public.user_restaurant_ids())));
CREATE POLICY "Members can update order items" ON public.order_items FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders parent_order WHERE parent_order.id = order_id AND parent_order.restaurant_id IN (SELECT public.user_restaurant_ids())))
WITH CHECK (EXISTS (SELECT 1 FROM public.orders parent_order WHERE parent_order.id = order_id AND parent_order.restaurant_id IN (SELECT public.user_restaurant_ids())));

CREATE TABLE public.order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  actor_id UUID,
  status public.order_status NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.order_events TO authenticated;
GRANT ALL ON public.order_events TO service_role;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view order events" ON public.order_events FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders parent_order WHERE parent_order.id = order_id AND parent_order.restaurant_id IN (SELECT public.user_restaurant_ids())));
CREATE POLICY "Members can add order events" ON public.order_events FOR INSERT TO authenticated
WITH CHECK (actor_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.orders parent_order WHERE parent_order.id = order_id AND parent_order.restaurant_id IN (SELECT public.user_restaurant_ids())));

CREATE TABLE public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  call_id UUID REFERENCES public.calls(id) ON DELETE SET NULL,
  reservation_number TEXT NOT NULL DEFAULT ('DL-R' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  reservation_start TIMESTAMPTZ NOT NULL,
  party_size INTEGER NOT NULL CHECK (party_size > 0),
  notes TEXT NOT NULL DEFAULT '',
  status public.reservation_status NOT NULL DEFAULT 'confirmed',
  source TEXT NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'test', 'manual')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, reservation_number)
);
GRANT SELECT, INSERT, UPDATE ON public.reservations TO authenticated;
GRANT ALL ON public.reservations TO service_role;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view reservations" ON public.reservations FOR SELECT TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can create test reservations" ON public.reservations FOR INSERT TO authenticated
WITH CHECK (source IN ('test', 'manual') AND restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can update reservations" ON public.reservations FOR UPDATE TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids())) WITH CHECK (restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE TABLE public.callback_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  call_id UUID REFERENCES public.calls(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.callback_requests TO authenticated;
GRANT ALL ON public.callback_requests TO service_role;
ALTER TABLE public.callback_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view callbacks" ON public.callback_requests FOR SELECT TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Members can update callbacks" ON public.callback_requests FOR UPDATE TO authenticated
USING (restaurant_id IN (SELECT public.user_restaurant_ids())) WITH CHECK (restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER restaurants_set_updated_at BEFORE UPDATE ON public.restaurants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER opening_hours_set_updated_at BEFORE UPDATE ON public.opening_hours FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER menu_sections_set_updated_at BEFORE UPDATE ON public.menu_sections FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER menu_items_set_updated_at BEFORE UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER reservations_set_updated_at BEFORE UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER callbacks_set_updated_at BEFORE UPDATE ON public.callback_requests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'phone', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.create_restaurant(_name TEXT, _notification_email TEXT)
RETURNS public.restaurants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_restaurant public.restaurants;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to create a restaurant';
  END IF;
  IF length(trim(_name)) < 2 OR length(trim(_name)) > 120 THEN
    RAISE EXCEPTION 'Restaurant name must be between 2 and 120 characters';
  END IF;
  IF _notification_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Enter a valid notification email';
  END IF;

  INSERT INTO public.restaurants (name, slug, notification_email, created_by, greeting)
  VALUES (
    trim(_name),
    substr(lower(trim(BOTH '-' FROM regexp_replace(trim(_name), '[^a-zA-Z0-9]+', '-', 'g'))), 1, 70) || '-' || substr(gen_random_uuid()::text, 1, 8),
    lower(trim(_notification_email)),
    (SELECT auth.uid()),
    'Thanks for calling ' || trim(_name) || '. How can I help you today?'
  )
  RETURNING * INTO new_restaurant;

  INSERT INTO public.user_roles (user_id, restaurant_id, role)
  VALUES ((SELECT auth.uid()), new_restaurant.id, 'owner');

  INSERT INTO public.opening_hours (restaurant_id, day_of_week, open_time, close_time)
  SELECT new_restaurant.id, day_number, '11:30'::time, '21:00'::time
  FROM generate_series(0, 6) AS day_number;

  RETURN new_restaurant;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_restaurant(TEXT, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_restaurant(TEXT, TEXT) TO authenticated, service_role;

CREATE INDEX user_roles_user_restaurant_idx ON public.user_roles(user_id, restaurant_id);
CREATE INDEX user_roles_restaurant_idx ON public.user_roles(restaurant_id);
CREATE INDEX opening_hours_restaurant_idx ON public.opening_hours(restaurant_id);
CREATE INDEX menu_sections_restaurant_position_idx ON public.menu_sections(restaurant_id, position);
CREATE INDEX menu_items_restaurant_idx ON public.menu_items(restaurant_id);
CREATE INDEX menu_items_section_position_idx ON public.menu_items(section_id, position);
CREATE INDEX menu_option_groups_item_idx ON public.menu_option_groups(menu_item_id);
CREATE INDEX menu_options_group_idx ON public.menu_options(option_group_id);
CREATE INDEX delivery_areas_restaurant_postcode_idx ON public.delivery_areas(restaurant_id, postcode);
CREATE INDEX calls_restaurant_started_idx ON public.calls(restaurant_id, started_at DESC);
CREATE INDEX orders_restaurant_created_idx ON public.orders(restaurant_id, created_at DESC);
CREATE INDEX orders_call_idx ON public.orders(call_id);
CREATE INDEX order_items_order_idx ON public.order_items(order_id);
CREATE INDEX order_items_menu_item_idx ON public.order_items(menu_item_id);
CREATE INDEX order_events_order_idx ON public.order_events(order_id);
CREATE INDEX reservations_restaurant_start_idx ON public.reservations(restaurant_id, reservation_start);
CREATE INDEX reservations_call_idx ON public.reservations(call_id);
CREATE INDEX callbacks_restaurant_created_idx ON public.callback_requests(restaurant_id, created_at DESC);
CREATE INDEX callbacks_call_idx ON public.callback_requests(call_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.reservations;