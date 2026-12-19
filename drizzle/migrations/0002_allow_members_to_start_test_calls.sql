GRANT INSERT ON public.calls TO authenticated;
CREATE POLICY "Members can start browser test calls" ON public.calls FOR INSERT TO authenticated
WITH CHECK (direction = 'test' AND access_source = 'browser' AND restaurant_id IN (SELECT public.user_restaurant_ids()));