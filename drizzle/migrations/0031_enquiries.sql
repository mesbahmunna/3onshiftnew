ALTER TABLE public.callback_requests
  ADD COLUMN IF NOT EXISTS enquiry_type text NOT NULL DEFAULT 'callback'
    CHECK (enquiry_type IN ('callback', 'owner_request', 'hours_or_info', 'food_availability', 'general')),
  ADD COLUMN IF NOT EXISTS resolution_note text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS auto_resolved boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS callback_requests_restaurant_status_idx
  ON public.callback_requests (restaurant_id, status, created_at DESC);

CREATE OR REPLACE FUNCTION public.notify_callback_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status = 'new' AND NOT COALESCE(NEW.auto_resolved, false) THEN
    PERFORM public.notify_restaurant_event(
      NEW.restaurant_id,
      'call.callback',
      'Callback requested',
      concat_ws(' · ', NULLIF(NEW.customer_name, ''), NULLIF(NEW.customer_phone, ''), NULLIF(left(NEW.reason, 80), '')),
      '/enquiries',
      false,
      NEW.id
    );
  END IF;
  RETURN NEW;
END $function$;
