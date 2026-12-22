ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS reservation_color text NOT NULL DEFAULT '#0d1424'
  CHECK (reservation_color ~ '^#[0-9a-fA-F]{6}$');
