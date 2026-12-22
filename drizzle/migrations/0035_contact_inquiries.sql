CREATE TABLE IF NOT EXISTS public.contact_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_id text NOT NULL,
  name text NOT NULL,
  restaurant_name text NOT NULL DEFAULT '',
  email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  country text NOT NULL DEFAULT '',
  enquiry_type text NOT NULL,
  routing_destination text NOT NULL,
  interested_services text[] NOT NULL DEFAULT '{}'::text[],
  attachment_name text NOT NULL DEFAULT '',
  topic text NOT NULL,
  message text NOT NULL,
  webhook_delivered boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE public.contact_inquiries FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.contact_inquiries TO service_role;
ALTER TABLE public.contact_inquiries ENABLE ROW LEVEL SECURITY;
