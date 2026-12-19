import type { getOrders } from "@/lib/service.functions";
import { Printer } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";

type Order = Awaited<ReturnType<typeof getOrders>>[number];

/** Only the fields the ticket prints, so a made-up sample can use the same layout. */
export type TicketOrder = Pick<
  Order,
  | "order_number"
  | "order_type"
  | "requested_at"
  | "customer_name"
  | "customer_phone"
  | "delivery_address"
  | "delivery_suburb"
  | "delivery_postcode"
  | "notes"
  | "created_at"
  | "source"
> & { items: Pick<Order["items"][number], "id" | "quantity" | "name" | "options" | "notes">[] };

export function KitchenTicket({ order, restaurantName, timezone, readOnly = false }: { order: TicketOrder; restaurantName: string; timezone: string; readOnly?: boolean }) {
  const printTicket = () => {
    document.body.classList.add("printing-ticket");
    const cleanup = () => document.body.classList.remove("printing-ticket");
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
    window.setTimeout(cleanup, 60_000);
  };
  return <div className="kitchen-ticket mx-auto max-w-md border-2 border-dashed bg-card p-6 font-mono text-foreground">
    {!readOnly && <Button type="button" variant="outline" size="sm" className="no-print mb-4 w-full font-sans" onClick={printTicket}><Printer className="size-4" /> Print ticket</Button>}
    <div className="text-center"><p className="text-xs font-bold uppercase tracking-[0.18em]">{restaurantName}</p><h2 className="mt-2 font-mono text-2xl font-bold">{order.order_number}</h2><p className="mt-1 text-sm font-bold uppercase">{order.order_type}</p></div>
    <div className="my-5 border-y border-dashed py-4 text-sm"><div className="flex justify-between gap-4"><span>Requested</span><strong>{formatDateTime(order.requested_at, timezone)}</strong></div><div className="mt-2 flex justify-between gap-4"><span>Customer</span><strong>{order.customer_name}</strong></div><div className="mt-2 flex justify-between gap-4"><span>Phone</span><strong>{order.customer_phone}</strong></div>{order.order_type === "delivery" && <p className="mt-3 text-sm font-bold">{order.delivery_address}, {order.delivery_suburb} {order.delivery_postcode}</p>}</div>
    <div className="space-y-4">{order.items.map((item) => <div key={item.id}><div className="flex items-start gap-3"><span className="text-xl font-bold">{item.quantity}×</span><div className="flex-1"><p className="text-base font-bold uppercase">{item.name}</p>{Array.isArray(item.options) && item.options.map((option, index) => typeof option === "object" && option !== null && "name" in option ? <p key={index} className="mt-1 text-sm">+ {String(option["name"])}</p> : null)}{item.notes && <p className="mt-1 text-sm font-bold">NOTE: {item.notes}</p>}</div></div></div>)}</div>
    {order.notes && <div className="mt-5 border-y border-dashed py-4 text-sm font-bold">ORDER NOTES: {order.notes}</div>}
    <p className="mt-6 text-center text-xs">Received {formatDateTime(order.created_at, timezone)} · {order.source === "ai" ? "AI receptionist" : "Test order"}</p>
  </div>;
}
