DROP TRIGGER orders_notify ON public.orders;
CREATE TRIGGER orders_notify AFTER INSERT OR UPDATE OF status, payment_status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.notify_order_change();