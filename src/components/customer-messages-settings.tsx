import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useRestaurant } from "@/components/restaurant-provider";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { formatDateTime } from "@/lib/format";
import { buildOrderConfirmationText } from "@/lib/order-text";
import { formatAuNumber, normaliseAuNumber } from "@/lib/phone-rules";
import { updateRestaurant } from "@/lib/workspace.functions";

const STATUS_LABELS: Record<string, string> = { sent: "Sent", failed: "Failed", not_sent: "Not sent", pending: "Sending" };

export function CustomerMessagesSettings() {
  const { restaurant, refresh } = useRestaurant();
  const updateFn = useServerFn(updateRestaurant);
  const restaurantId = restaurant?.id;
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => updateFn({ data: { restaurantId: restaurantId!, sms_order_confirmation_enabled: enabled } }),
    onSuccess: async (_, enabled) => {
      await refresh();
      toast.success(enabled ? "Customers will get a confirmation text" : "Confirmation texts turned off");
    },
    onError: () => toast.error("That change was not saved. Try again."),
  });
  const recent = useQuery({
    queryKey: ["sms-messages", restaurantId],
    enabled: Boolean(restaurantId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sms_messages")
        .select("id, to_number, status, detail, created_at, orders(order_number)")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw new Error(error.message);
      return data;
    },
  });
  if (!restaurant) return null;

  const preview = buildOrderConfirmationText({
    restaurantName: restaurant.name,
    restaurantPhone: formatAuNumber(normaliseAuNumber(restaurant.phone) ?? restaurant.phone),
    orderNumber: "A-1042",
    customerName: "Sam",
    orderType: "pickup",
    totalCents: 4550,
    requestedAt: null,
    timezone: restaurant.timezone,
    readyMinutes: restaurant.pickup_preparation_minutes,
    items: [{ name: "Margherita", quantity: 2, options: ["Large"] }, { name: "Garlic bread", quantity: 1, options: [] }],
  });

  return (
    <section aria-labelledby="customer-messages" className="mt-10 border-t pt-8">
      <h3 id="customer-messages" className="text-xl font-semibold">Text messages to customers</h3>
      <div className="mt-4 flex items-start justify-between gap-4 rounded-2xl border p-4">
        <div>
          <Label htmlFor="sms-confirmation" className="text-base font-medium">Order confirmation text</Label>
          <p className="mt-1 text-sm text-muted-foreground">
            Sent as soon as a phone or website order is confirmed, with the items, total and time. Test orders never send a text.
          </p>
        </div>
        <Switch id="sms-confirmation" checked={restaurant.sms_order_confirmation_enabled} disabled={toggle.isPending} onCheckedChange={(value) => toggle.mutate(value)} />
      </div>
      {restaurant.phone_number ? (
        <p className="mt-3 text-sm text-muted-foreground">Texts are sent from your AI number, <span className="font-medium text-foreground">{formatAuNumber(restaurant.phone_number)}</span>, to Australian mobile numbers.</p>
      ) : (
        <p role="note" className="mt-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          No texts can be sent yet: this restaurant has no AI number. Choose one in Settings → Phone.
        </p>
      )}
      <p className="mt-3 text-sm text-muted-foreground">The text carries a secure link to pay online, and the order shows as Paid when the customer uses it. With a verified payout account (Settings → Payments) the money goes straight to you; until then 3onShift receives it and passes it on. Customers can still pay on pickup or delivery.</p>

      <h4 className="mt-6 text-sm font-semibold">Example</h4>
      <pre className="mt-2 max-w-md whitespace-pre-wrap rounded-2xl bg-muted p-4 font-sans text-sm">{preview}</pre>

      <h4 className="mt-6 text-sm font-semibold">Recent texts</h4>
      {recent.error ? (
        <p className="mt-2 text-sm text-destructive">Recent texts could not be loaded.</p>
      ) : !recent.data?.length ? (
        <p className="mt-2 text-sm text-muted-foreground">No texts yet.</p>
      ) : (
        <ul className="mt-2 divide-y rounded-2xl border text-sm">
          {recent.data.map((message) => (
            <li key={message.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block truncate font-medium">Order {message.orders?.order_number ?? "—"} · {message.to_number || "no number"}</span>
                <span className="block truncate text-xs text-muted-foreground">{formatDateTime(message.created_at, restaurant.timezone)}{message.detail ? ` · ${message.detail}` : ""}</span>
              </span>
              <span className={message.status === "sent" ? "font-medium text-success" : "font-medium text-muted-foreground"}>{STATUS_LABELS[message.status] ?? message.status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
