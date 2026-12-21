import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  ChevronRight,
  CircleDot,
  Copy,
  LoaderCircle,
  MessageSquareText,
  Plus,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeading } from "@/components/app-shell";
import {
  CallRecordingPlayer,
  OrderCallRecordingButton,
  SyncCallLogsButton,
} from "@/components/call-recording-player";
import { needsCallLogSync } from "@/lib/call-recording-rules";
import { getCallLogSyncStatus } from "@/lib/call-recordings.functions";
import { KitchenTicket } from "@/components/kitchen-ticket";
import { useRestaurant } from "@/components/restaurant-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useServiceRealtime } from "@/hooks/use-service-realtime";
import { formatAud, formatDateTime } from "@/lib/format";
import { paymentBadge } from "@/lib/order-payment-rules";
import {
  copyOrderPaymentLink,
  createTestOrder,
  getOrders,
  updateOrderStatus,
} from "@/lib/service.functions";
import { getMenu } from "@/lib/menu.functions";

type Order = Awaited<ReturnType<typeof getOrders>>[number];

export const Route = createFileRoute("/_authenticated/_workspace/orders")({
  head: () => ({
    meta: [
      { title: "Live Orders | 3onShift" },
      { name: "description", content: "Accept, prepare and complete restaurant phone orders." },
      { property: "og:title", content: "Live restaurant orders | 3onShift" },
      {
        property: "og:description",
        content: "Manage incoming restaurant orders and kitchen tickets.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OrdersPage,
});

function OrdersPage() {
  const { restaurant, role } = useRestaurant();
  const queryClient = useQueryClient();
  useServiceRealtime(restaurant!.id);
  const { data: orders = [] } = useQuery({
    queryKey: ["orders", restaurant!.id],
    queryFn: () => getOrders({ data: { restaurantId: restaurant!.id } }),
  });
  const syncStatus = useQuery({
    queryKey: ["call-sync-status", restaurant!.id],
    queryFn: () => getCallLogSyncStatus({ data: { restaurantId: restaurant!.id } }),
  });
  const canSyncLogs = syncStatus.data?.enabled ?? false;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [transcriptOrderId, setTranscriptOrderId] = useState<string | null>(null);
  const [inlineAudio, setInlineAudio] = useState<{ orderId: string; url: string } | null>(null);
  const transcriptOrder = orders.find((o) => o.id === transcriptOrderId) ?? null;
  const [showTestOrder, setShowTestOrder] = useState(false);
  const active = orders.filter((order) => !["completed", "cancelled"].includes(order.status));
  const selected =
    orders.find((order) => order.id === selectedId) ??
    active[0] ??
    (orders[0] as Order | undefined);

  const setStatus = async (order: Order, status: Order["status"]) => {
    try {
      await updateOrderStatus({
        data: { orderId: order.id, restaurantId: restaurant!.id, status },
      });
      await queryClient.invalidateQueries({ queryKey: ["orders", restaurant!.id] });
      toast.success(`Order marked ${status.replace("_", " ")}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update order");
    }
  };

  return (
    <div className="p-4 lg:p-8">
      <PageHeading
        eyebrow="Service pass"
        title="Live orders"
        description="New AI orders appear here automatically. Accept each order and keep the kitchen moving."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="size-2 animate-pulse rounded-full bg-success" /> Live
            </div>
            <Button onClick={() => setShowTestOrder(true)}>
              <Plus className="size-4" /> Add test order
            </Button>
          </div>
        }
      />
      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card px-6 py-20 text-center">
          <CircleDot className="mx-auto size-10 text-primary" />
          <h2 className="mt-4 font-display text-3xl">The pass is clear.</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Add a clearly labelled test order to check live updates and the kitchen ticket.
          </p>
          <Button className="mt-6" onClick={() => setShowTestOrder(true)}>
            <Plus className="size-4" /> Add test order
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            {orders.map((order) => (
              <article
                key={order.id}
                className={`rounded-2xl border bg-card p-5 transition ${selected?.id === order.id ? "border-primary ring-2 ring-primary/10" : ""}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setSelectedId(order.id)}
                    className="flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{order.order_number}</span>
                      <Badge variant="outline">{order.order_type}</Badge>
                      <Badge variant={order.sourceLabel === "Test order" ? "secondary" : "default"}>
                        {order.sourceLabel}
                      </Badge>
                    </div>
                    <p className="mt-2 font-medium">
                      {order.customer_name} · {order.customer_phone}
                    </p>
                    <p className="mt-1 text-xs font-medium text-foreground">
                      {order.order_type === "delivery" ? "Delivery" : "Pickup"}:{" "}
                      {formatDateTime(order.requested_at, restaurant!.timezone)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Received {formatDateTime(order.created_at, restaurant!.timezone)}
                    </p>
                  </button>
                  <div className="flex flex-col items-end text-right">
                    <p className="font-display text-2xl">{formatAud(order.total_cents)}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
                      <StatusBadge status={order.status} />
                      <PaymentBadgeLabel order={order} restaurantId={restaurant!.id} />
                    </div>
                  </div>
                </div>
                <div className="mt-4 space-y-2 border-t pt-4">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex justify-between gap-4 text-sm">
                      <span>
                        <strong>{item.quantity}×</strong> {item.name}
                        <span className="block text-xs text-muted-foreground">
                          {Array.isArray(item.options)
                            ? item.options
                                .map((option) =>
                                  typeof option === "object" && option !== null && "name" in option
                                    ? String(option["name"])
                                    : "",
                                )
                                .filter(Boolean)
                                .join(", ")
                            : ""}
                          {item.notes ? ` · ${item.notes}` : ""}
                        </span>
                      </span>
                      <span>{formatAud(item.line_total_cents)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
                  {order.status === "new" && (
                    <Button size="sm" onClick={() => setStatus(order, "accepted")}>
                      <Check className="size-4" /> Accept order
                    </Button>
                  )}
                  {order.status === "accepted" && (
                    <Button size="sm" onClick={() => setStatus(order, "preparing")}>
                      Start preparing <ChevronRight className="size-4" />
                    </Button>
                  )}
                  {order.status === "preparing" && (
                    <Button size="sm" onClick={() => setStatus(order, "ready")}>
                      Mark ready <Check className="size-4" />
                    </Button>
                  )}
                  {order.status === "ready" && (
                    <Button size="sm" onClick={() => setStatus(order, "completed")}>
                      Complete order
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setSelectedId(order.id)}>
                    <Printer className="size-4" /> View ticket
                  </Button>
                  {(order.call?.transcript || order.call?.summary) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setTranscriptOrderId(order.id)}
                    >
                      <MessageSquareText className="size-4" />{" "}
                      {order.call.purpose === "ghl_web_chat"
                        ? "Chat transcript"
                        : "Call transcript"}
                    </Button>
                  )}
                  {order.call && order.call.purpose !== "ghl_web_chat" && (
                    <OrderCallRecordingButton
                      callId={order.call.id}
                      restaurantId={restaurant!.id}
                      recording={
                        order.call.recordings.find((r) => r.status === "ready") ??
                        order.call.recordings[0]
                      }
                      canSync={canSyncLogs}
                      isPlaying={inlineAudio?.orderId === order.id}
                      onPlay={(url) => setInlineAudio({ orderId: order.id, url })}
                      onStop={() => setInlineAudio(null)}
                    />
                  )}
                  {canSyncLogs &&
                    order.call?.purpose === "ghl_web_chat" &&
                    needsCallLogSync(order.call) && (
                      <SyncCallLogsButton
                        callId={order.call.id}
                        restaurantId={restaurant!.id}
                        purpose={order.call.purpose}
                      />
                    )}
                  {!["completed", "cancelled"].includes(order.status) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => setStatus(order, "cancelled")}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
                {inlineAudio?.orderId === order.id && (
                  <div className="mt-3">
                    <audio
                      controls
                      autoPlay
                      preload="auto"
                      src={inlineAudio.url}
                      className="h-10 w-full max-w-md"
                      onError={() => setInlineAudio(null)}
                    >
                      <track kind="captions" />
                    </audio>
                  </div>
                )}
              </article>
            ))}
          </div>
          <aside className="space-y-4 rounded-2xl border bg-card p-5 xl:sticky xl:top-24 xl:self-start">
            {selected ? (
              <>
                <KitchenTicket
                  order={selected}
                  restaurantName={restaurant!.name}
                  timezone={restaurant!.timezone}
                />
                {selected.call &&
                  (selected.call.recordings.length > 0 ||
                    selected.call.summary ||
                    selected.call.transcript ||
                    (canSyncLogs && needsCallLogSync(selected.call))) && (
                    <div className="no-print space-y-3 border-t pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {selected.call.purpose === "ghl_web_chat"
                            ? "Web chat log"
                            : "Call recording & transcript"}
                        </p>
                        {canSyncLogs &&
                          (needsCallLogSync(selected.call) ||
                            selected.call.purpose === "ghl_web_chat") && (
                            <SyncCallLogsButton
                              callId={selected.call.id}
                              restaurantId={restaurant!.id}
                              purpose={selected.call.purpose}
                              label={
                                selected.call.purpose === "ghl_web_chat" && selected.call.transcript
                                  ? "Refresh chat"
                                  : undefined
                              }
                            />
                          )}
                      </div>
                      {selected.call.recordings.map((recording) => (
                        <CallRecordingPlayer
                          key={recording.id}
                          recording={recording}
                          restaurantId={restaurant!.id}
                          timezone={restaurant!.timezone}
                          canDelete={role === "owner"}
                        />
                      ))}
                      {selected.call.summary && (
                        <p className="rounded-xl bg-muted/50 p-3 text-xs leading-5 text-muted-foreground">
                          {selected.call.summary}
                        </p>
                      )}
                      {selected.call.transcript && (
                        <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl border bg-background p-3 font-sans text-xs leading-5">
                          {selected.call.transcript}
                        </pre>
                      )}
                    </div>
                  )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Select an order to view its kitchen ticket.
              </p>
            )}
          </aside>
        </div>
      )}
      <Dialog
        open={Boolean(transcriptOrder)}
        onOpenChange={(open) => {
          if (!open) setTranscriptOrderId(null);
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {transcriptOrder?.order_number} —{" "}
              {transcriptOrder?.call?.purpose === "ghl_web_chat"
                ? "Chat transcript"
                : "Call recording & transcript"}
            </DialogTitle>
            <DialogDescription>
              {transcriptOrder?.customer_name} · {transcriptOrder?.customer_phone}
            </DialogDescription>
          </DialogHeader>
          {transcriptOrder?.call && (
            <div className="space-y-4 text-sm">
              {canSyncLogs &&
                (needsCallLogSync(transcriptOrder.call) ||
                  transcriptOrder.call.purpose === "ghl_web_chat") && (
                  <div>
                    <SyncCallLogsButton
                      callId={transcriptOrder.call.id}
                      restaurantId={restaurant!.id}
                      purpose={transcriptOrder.call.purpose}
                      label={
                        transcriptOrder.call.purpose === "ghl_web_chat" &&
                        transcriptOrder.call.transcript
                          ? "Refresh full chat"
                          : undefined
                      }
                    />
                  </div>
                )}
              {transcriptOrder.call.recordings.map((recording) => (
                <CallRecordingPlayer
                  key={recording.id}
                  recording={recording}
                  restaurantId={restaurant!.id}
                  timezone={restaurant!.timezone}
                  canDelete={role === "owner"}
                />
              ))}
              {transcriptOrder.call.summary && (
                <div className="rounded-xl bg-muted p-3 text-xs leading-5">
                  {transcriptOrder.call.summary}
                </div>
              )}
              <pre className="whitespace-pre-wrap rounded-xl border bg-background p-4 font-sans text-xs leading-6">
                {transcriptOrder.call.transcript || "No transcript captured."}
              </pre>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <TestOrderDialog
        open={showTestOrder}
        onOpenChange={setShowTestOrder}
        restaurantId={restaurant!.id}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ["orders", restaurant!.id] })}
      />
    </div>
  );
}

function PaymentBadgeLabel({ order, restaurantId }: { order: Order; restaurantId: string }) {
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  // Test orders never get a payment link, so a payment label would only mislead.
  if (order.source === "test") return null;
  const badge = paymentBadge(order);
  const tone =
    badge.tone === "paid"
      ? "border-success/40 bg-success/10 text-success"
      : badge.tone === "waiting"
        ? "border-warning/40 bg-warning/10"
        : "text-muted-foreground";

  async function handleCopyPaymentLink() {
    if (copying) return;
    setCopying(true);
    try {
      const { url } = await copyOrderPaymentLink({
        data: { orderId: order.id, restaurantId },
      });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Payment link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not copy payment link");
    } finally {
      setCopying(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-1">
      <Badge variant="outline" className={tone}>
        {badge.label}
      </Badge>
      {badge.label === "Payment link sent" && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-6 rounded-md text-muted-foreground hover:text-foreground"
          title="Copy payment link"
          aria-label="Copy payment link"
          disabled={copying}
          onClick={() => void handleCopyPaymentLink()}
        >
          {copying ? (
            <LoaderCircle className="size-3.5 animate-spin" />
          ) : copied ? (
            <Check className="size-3.5 text-success" />
          ) : (
            <Copy className="size-3.5" />
          )}
        </Button>
      )}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "cancelled" ? "destructive" : status === "completed" ? "secondary" : "default";
  return <Badge variant={variant}>{status.replace("_", " ")}</Badge>;
}

function TestOrderDialog({
  open,
  onOpenChange,
  restaurantId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: string;
  onCreated: () => Promise<unknown>;
}) {
  const { data: menu } = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu({ data: { restaurantId } }),
    enabled: open,
  });
  const items = menu?.items.filter((item) => item.available && !item.sold_out) ?? [];
  const [itemId, setItemId] = useState("");
  const [orderType, setOrderType] = useState<"pickup" | "delivery">("pickup");
  const [quantity, setQuantity] = useState(1);
  const [name, setName] = useState("Test Guest");
  const [phone, setPhone] = useState("+61400000000");
  const [notes, setNotes] = useState("");
  const [address, setAddress] = useState("");
  const [suburb, setSuburb] = useState("");
  const [postcode, setPostcode] = useState("");
  const [saving, setSaving] = useState(false);
  const selectedItem = items.find((item) => item.id === itemId) ?? items[0];

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedItem) return;
    setSaving(true);
    try {
      const optionIds =
        menu?.groups
          .filter(
            (group) =>
              group.menu_item_id === selectedItem.id &&
              (group.required || group.minimum_choices > 0),
          )
          .map(
            (group) =>
              menu.options.find((option) => option.option_group_id === group.id && option.available)
                ?.id,
          )
          .filter((id): id is string => Boolean(id)) ?? [];
      await createTestOrder({
        data: {
          restaurantId,
          menuItemId: selectedItem.id,
          optionIds,
          quantity,
          orderType,
          customerName: name,
          customerPhone: phone,
          notes: notes || null,
          ...(orderType === "delivery" ? { addressLine1: address, suburb, postcode } : {}),
        },
      });
      await onCreated();
      toast.success("Test order added to the live pass");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create test order");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a test order</DialogTitle>
          <DialogDescription>
            This creates a real order labelled “test”, using the same menu prices and confirmation
            records as the AI receptionist.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="test-order-item" className="mb-2 block">
              Menu item
            </Label>
            <Select
              value={selectedItem?.id ?? ""}
              onValueChange={setItemId}
              disabled={!items.length}
            >
              <SelectTrigger id="test-order-item">
                <SelectValue
                  placeholder={items.length ? "Choose an item" : "Add a menu item first"}
                />
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name} · {formatAud(item.price_cents)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="test-order-type" className="mb-2 block">
                Order type
              </Label>
              <Select
                value={orderType}
                onValueChange={(value) => setOrderType(value as "pickup" | "delivery")}
              >
                <SelectTrigger id="test-order-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pickup">Pickup</SelectItem>
                  <SelectItem value="delivery">Delivery</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="test-order-quantity">Quantity</Label>
              <Input
                id="test-order-quantity"
                className="mt-2"
                type="number"
                min={1}
                max={20}
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="test-order-name">Customer name</Label>
              <Input
                id="test-order-name"
                className="mt-2"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="test-order-phone">Phone</Label>
              <Input
                id="test-order-phone"
                className="mt-2"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                required
              />
            </div>
          </div>
          {orderType === "delivery" && (
            <>
              <div>
                <Label htmlFor="test-order-address">Street address</Label>
                <Input
                  id="test-order-address"
                  className="mt-2"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="test-order-suburb">Suburb</Label>
                  <Input
                    id="test-order-suburb"
                    className="mt-2"
                    value={suburb}
                    onChange={(event) => setSuburb(event.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="test-order-postcode">Postcode</Label>
                  <Input
                    id="test-order-postcode"
                    className="mt-2"
                    value={postcode}
                    onChange={(event) => setPostcode(event.target.value)}
                    required
                  />
                </div>
              </div>
            </>
          )}
          <div>
            <Label htmlFor="test-order-notes">Kitchen notes (optional)</Label>
            <Textarea
              id="test-order-notes"
              className="mt-2"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
          {selectedItem && (
            <div className="flex items-start gap-2 rounded-lg bg-secondary/70 p-3 text-xs text-muted-foreground">
              <AlertCircle className="mt-0.5 size-4 shrink-0" /> Required choices use the first
              available option. Total: {formatAud(selectedItem.price_cents * quantity)} before
              required surcharges and delivery.
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !selectedItem}>
              {saving ? "Adding…" : "Add test order"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
