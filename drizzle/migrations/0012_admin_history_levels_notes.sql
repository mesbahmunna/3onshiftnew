ALTER TABLE public.platform_admins ADD COLUMN level text NOT NULL DEFAULT 'full';
ALTER TABLE public.platform_admins ADD CONSTRAINT platform_admins_level_check CHECK (level IN ('full', 'support'));

CREATE TABLE public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  target_label text NOT NULL DEFAULT '',
  restaurant_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_audit_log TO service_role;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
CREATE INDEX admin_audit_log_created_idx ON public.admin_audit_log (created_at DESC, id DESC);
CREATE INDEX admin_audit_log_restaurant_idx ON public.admin_audit_log (restaurant_id, created_at DESC);
CREATE INDEX admin_audit_log_actor_idx ON public.admin_audit_log (actor_id, created_at DESC);
CREATE INDEX admin_audit_log_target_idx ON public.admin_audit_log (target_type, target_id, created_at DESC);

CREATE TABLE public.admin_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type text NOT NULL CHECK (target_type IN ('restaurant', 'user')),
  target_id uuid NOT NULL,
  author_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_notes TO service_role;
ALTER TABLE public.admin_notes ENABLE ROW LEVEL SECURITY;
CREATE INDEX admin_notes_target_idx ON public.admin_notes (target_type, target_id, created_at DESC);