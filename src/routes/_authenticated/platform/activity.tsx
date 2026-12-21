import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, LoaderCircle, Search } from "lucide-react";
import { toast } from "sonner";
import { CallRecordingPlayer, SyncCallLogsButton } from "@/components/call-recording-player";
import { needsCallLogSync } from "@/lib/call-recording-rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  adminUpdateCallbackStatus,
  adminUpdateOrderStatus,
  adminUpdateReservationStatus,
  listAdminActivity,
} from "@/lib/admin.functions";
import { formatDuration } from "@/lib/admin-overview";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatAud, formatDateTime } from "@/lib/format";

const ACTIVITY_TABS = ["calls", "orders", "reservations", "callbacks"] as const;
type ActivityTab = (typeof ACTIVITY_TABS)[number];
const SOURCES = ["all", "real", "test"] as const;
type ActivitySource = (typeof SOURCES)[number];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ActivitySearch = {
  tab?: ActivityTab;
  restaurant?: string;
  source?: ActivitySource;
  from?: string;
  to?: string;
  q?: string;
};

export const Route = createFileRoute("/_authenticated/platform/activity")({
  validateSearch: (search: Record<string, unknown>): ActivitySearch => {
    const result: ActivitySearch = {};
    const tab = search["tab"];
    if (ACTIVITY_TABS.includes(tab as ActivityTab) && tab !== "calls") {
      result.tab = tab as ActivityTab;
    }
    const restaurant = search["restaurant"];
    if (typeof restaurant === "string" && UUID.test(restaurant)) result.restaurant = restaurant;
    const source = search["source"];
    if (source === "real" || source === "test") result.source = source;
    const from = search["from"];
    if (typeof from === "string" && DATE.test(from)) result.from = from;
    const to = search["to"];
    if (typeof to === "string" && DATE.test(to)) result.to = to;
    const q = search["q"];
    if (typeof q === "string" && q.trim()) result.q = q.trim().slice(0, 80);
    return result;
  },
  head: () => ({
    meta: [
      { title: "Platform activity | 3onShift" },
      {
        name: "description",
        content: "Review restaurant calls, orders, reservations and callback requests.",
      },
      { property: "og:title", content: "Platform activity | 3onShift" },
      {
        property: "og:description",
        content: "Review restaurant calls, orders, reservations and callback requests.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminActivityPage,
});

type ActivityData = Awaited<ReturnType<typeof listAdminActivity>>;

function AdminActivityPage() {
  const queryClient = useQueryClient();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab: ActivityTab = search.tab ?? "calls";
  const [text, setText] = useState(search.q ?? "");
  const [limit, setLimit] = useState(100);
  const update = (patch: Partial<Record<keyof ActivitySearch, string | undefined>>) => {
    setLimit(100);
    void navigate({
      to: ".",
      replace: true,
      search: (prev) => {
        const next: Record<string, string> = {};
        for (const [key, value] of Object.entries({ ...prev, ...patch })) {
          if (value) next[key] = value;
        }
        return next as ActivitySearch;
      },
    });
  };
  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === (search.q ?? "")) return;
    const timer = setTimeout(() => update({ q: trimmed || undefined }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-activity", search, limit],
    queryFn: () =>
      listAdminActivity({
        data: {
          limit,
          ...(search.restaurant ? { restaurantId: search.restaurant } : {}),
          ...(search.source ? { source: search.source } : {}),
          ...(search.from ? { from: search.from } : {}),
          ...(search.to ? { to: search.to } : {}),
          ...(search.q ? { search: search.q } : {}),
        },
      }),
    // New calls and orders appear on their own within a few seconds.
    refetchInterval: 15_000,
    placeholderData: (previous) => previous,
  });

  const selectedCall = query.data?.calls.find((c) => c.id === selectedCallId) ?? null;
  const selectedOrder = query.data?.orders.find((o) => o.id === selectedOrderId) ?? null;

  const reload = () => queryClient.invalidateQueries({ queryKey: ["admin-activity"] });

  const orderStatus = useMutation({
    mutationFn: (payload: {
      orderId: string;
      status: "new" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
    }) => adminUpdateOrderStatus({ data: payload }),
    onSuccess: async () => {
      await reload();
      toast.success("Order status updated");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update order"),
  });

  const resStatus = useMutation({
    mutationFn: (payload: {
      reservationId: string;
      status: "confirmed" | "arrived" | "completed" | "cancelled";
    }) => adminUpdateReservationStatus({ data: payload }),
    onSuccess: async () => {
      await reload();
      toast.success("Reservation updated");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not update reservation"),
  });

  const cbStatus = useMutation({
    mutationFn: (payload: { callbackId: string; status: "new" | "contacted" | "closed" }) =>
      adminUpdateCallbackStatus({ data: payload }),
    onSuccess: async () => {
      await reload();
      toast.success("Callback updated");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update callback"),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Operations</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Live platform activity</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor calls, orders, reservations, and callback requests across every restaurant.
          </p>
        </div>
      </div>

      <div className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="activity-search">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="activity-search"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Guest name, phone, order or booking number"
              className="pl-9"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="activity-restaurant">Restaurant</Label>
          <select
            id="activity-restaurant"
            className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
            value={search.restaurant ?? ""}
            onChange={(e) => update({ restaurant: e.target.value || undefined })}
          >
            <option value="">All restaurants</option>
            {(query.data?.restaurants ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="activity-source">Show</Label>
          <select
            id="activity-source"
            className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
            value={search.source ?? "all"}
            onChange={(e) =>
              update({ source: e.target.value === "all" ? undefined : e.target.value })
            }
          >
            <option value="all">Real and test</option>
            <option value="real">Real only</option>
            <option value="test">Test only</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="activity-from">From</Label>
          <Input
            id="activity-from"
            type="date"
            value={search.from ?? ""}
            onChange={(e) => update({ from: e.target.value || undefined })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="activity-to">To</Label>
          <Input
            id="activity-to"
            type="date"
            value={search.to ?? ""}
            onChange={(e) => update({ to: e.target.value || undefined })}
          />
        </div>
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-16">
          <LoaderCircle className="size-7 animate-spin text-primary" />
        </div>
      ) : query.error || !query.data ? (
        <div className="rounded-2xl border bg-card p-6 text-sm text-destructive">
          {query.error instanceof Error ? query.error.message : "Could not load activity"}
        </div>
      ) : (
        <Tabs
          value={tab}
          onValueChange={(value) => update({ tab: value === "calls" ? undefined : value })}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList className="rounded-xl bg-muted p-1">
              <TabsTrigger value="calls">Calls ({query.data.calls.length})</TabsTrigger>
              <TabsTrigger value="orders">Orders ({query.data.orders.length})</TabsTrigger>
              <TabsTrigger value="reservations">
                Reservations ({query.data.reservations.length})
              </TabsTrigger>
              <TabsTrigger value="callbacks">Callbacks ({query.data.callbacks.length})</TabsTrigger>
            </TabsList>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={query.data[tab].length === 0}
              onClick={() => exportActivity(tab, query.data)}
            >
              <Download /> Export {tab}
            </Button>
          </div>

          <TabsContent value="calls">
            <div className="overflow-hidden rounded-2xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Restaurant</TableHead>
                    <TableHead>Source / Caller</TableHead>
                    <TableHead>Outcome</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead className="text-right">Transcript</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.calls.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.restaurantName}</TableCell>
                      <TableCell className="text-xs">
                        {c.access_source} · {c.customer_phone || "No caller ID"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {c.outcome}
                        {c.direction === "test" && " · test"}
                        {c.durationSeconds !== null && ` · ${formatDuration(c.durationSeconds)}`}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(c.started_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedCallId(c.id)}
                        >
                          Inspect
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="orders">
            <div className="overflow-hidden rounded-2xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Restaurant</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Type / Items</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Placed</TableHead>
                    <TableHead className="text-right">Recording / Log</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.orders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium">{o.restaurantName}</TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium">{o.customer_name}</p>
                        <p className="text-muted-foreground">{o.customer_phone}</p>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {o.order_type} · {o.items.length} items
                      </TableCell>
                      <TableCell className="font-semibold text-primary">
                        {formatAud(o.total_cents)}
                      </TableCell>
                      <TableCell>
                        <select
                          aria-label={`Status for order ${o.id}`}
                          className="h-8 rounded-md border bg-background px-2 text-xs"
                          value={o.status}
                          onChange={(e) =>
                            orderStatus.mutate({
                              orderId: o.id,
                              status: e.target.value as
                                | "new"
                                | "accepted"
                                | "preparing"
                                | "ready"
                                | "completed"
                                | "cancelled",
                            })
                          }
                        >
                          {["new", "accepted", "preparing", "ready", "completed", "cancelled"].map(
                            (st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ),
                          )}
                        </select>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(o.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        {o.call &&
                        (o.call.call_recordings.length > 0 ||
                          o.call.summary ||
                          o.call.transcript ||
                          (o.canSyncCall && needsCallLogSync(o.call))) ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedOrderId(o.id)}
                          >
                            Inspect
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="reservations">
            <div className="overflow-hidden rounded-2xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Restaurant</TableHead>
                    <TableHead>Guest</TableHead>
                    <TableHead>Party / Time</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.reservations.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.restaurantName}</TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium">{r.customer_name}</p>
                        <p className="text-muted-foreground">{r.customer_phone}</p>
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.party_size} guests · {formatDateTime(r.reservation_start)}
                      </TableCell>
                      <TableCell>
                        <select
                          aria-label={`Status for reservation ${r.id}`}
                          className="h-8 rounded-md border bg-background px-2 text-xs"
                          value={r.status}
                          onChange={(e) =>
                            resStatus.mutate({
                              reservationId: r.id,
                              status: e.target.value as
                                "confirmed" | "arrived" | "completed" | "cancelled",
                            })
                          }
                        >
                          {["confirmed", "arrived", "completed", "cancelled"].map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="callbacks">
            <div className="overflow-hidden rounded-2xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Restaurant</TableHead>
                    <TableHead>Caller</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.callbacks.map((cb) => (
                    <TableRow key={cb.id}>
                      <TableCell className="font-medium">{cb.restaurantName}</TableCell>
                      <TableCell className="text-xs">
                        {cb.customer_name || "Guest"} · {cb.customer_phone}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{cb.reason}</TableCell>
                      <TableCell className="text-xs">
                        {cb.status === "new"
                          ? "Waiting"
                          : cb.status === "contacted"
                            ? "Contacted"
                            : "Closed"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            cbStatus.mutate({
                              callbackId: cb.id,
                              status:
                                cb.status === "new"
                                  ? "contacted"
                                  : cb.status === "contacted"
                                    ? "closed"
                                    : "new",
                            })
                          }
                        >
                          {cb.status === "new"
                            ? "Mark contacted"
                            : cb.status === "contacted"
                              ? "Close"
                              : "Reopen"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {query.data.hasMore && (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                disabled={query.isFetching}
                onClick={() => setLimit((current) => Math.min(1000, current + 100))}
              >
                {query.isFetching && <LoaderCircle className="animate-spin" />}
                Show older
              </Button>
            </div>
          )}
          {!query.data.hasMore && query.data.limit >= 1000 && (
            <p className="text-center text-xs text-muted-foreground">
              Showing the latest 1,000 of each kind. Narrow the dates to see older activity.
            </p>
          )}
        </Tabs>
      )}

      <Dialog
        open={Boolean(selectedCall)}
        onOpenChange={(open) => {
          if (!open) setSelectedCallId(null);
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedCall?.restaurantName} — Call transcript</DialogTitle>
          </DialogHeader>
          {selectedCall && (
            <div className="space-y-4 text-sm">
              <p className="text-xs text-muted-foreground">
                {selectedCall.access_source} · {selectedCall.customer_phone || "No caller ID"} ·{" "}
                {selectedCall.outcome} · {formatDateTime(selectedCall.started_at)}
                {selectedCall.durationSeconds !== null &&
                  ` · ${formatDuration(selectedCall.durationSeconds)}`}
              </p>
              <p className="text-xs">
                <span className="font-medium">Result: </span>
                {selectedCall.produced.length
                  ? selectedCall.produced.join(", ")
                  : "No order, booking or callback came from this call."}
              </p>
              {selectedCall.canSyncCall && needsCallLogSync(selectedCall) && (
                <div>
                  <SyncCallLogsButton
                    callId={selectedCall.id}
                    restaurantId={selectedCall.restaurant_id}
                    purpose={selectedCall.purpose}
                  />
                </div>
              )}
              {selectedCall.error_message && (
                <p className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                  Error: {selectedCall.error_message}
                </p>
              )}
              {selectedCall.call_recordings.map((recording) => (
                <CallRecordingPlayer
                  key={recording.id}
                  recording={recording}
                  restaurantId={selectedCall.restaurant_id}
                  timezone={selectedCall.timezone}
                  canDelete={false}
                />
              ))}
              {selectedCall.summary && (
                <div className="rounded-xl bg-muted p-3 text-xs">{selectedCall.summary}</div>
              )}
              <pre className="whitespace-pre-wrap rounded-xl border bg-background p-4 font-sans text-xs leading-6">
                {selectedCall.transcript || "No transcript captured."}
              </pre>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(selectedOrder)}
        onOpenChange={(open) => {
          if (!open) setSelectedOrderId(null);
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedOrder?.restaurantName} — {selectedOrder?.order_number}
            </DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4 text-sm">
              <p className="text-xs text-muted-foreground">
                {selectedOrder.customer_name} · {selectedOrder.customer_phone} ·{" "}
                {selectedOrder.order_type} · {formatAud(selectedOrder.total_cents)}
              </p>
              {selectedOrder.canSyncCall &&
                selectedOrder.call &&
                needsCallLogSync(selectedOrder.call) && (
                  <div>
                    <SyncCallLogsButton
                      callId={selectedOrder.call.id}
                      restaurantId={selectedOrder.restaurant_id}
                      purpose={selectedOrder.call.purpose}
                    />
                  </div>
                )}
              {selectedOrder.call?.call_recordings.map((recording) => (
                <CallRecordingPlayer
                  key={recording.id}
                  recording={recording}
                  restaurantId={selectedOrder.restaurant_id}
                  timezone={selectedOrder.timezone}
                  canDelete={false}
                />
              ))}
              {selectedOrder.call?.summary && (
                <div className="rounded-xl bg-muted p-3 text-xs">{selectedOrder.call.summary}</div>
              )}
              <pre className="whitespace-pre-wrap rounded-xl border bg-background p-4 font-sans text-xs leading-6">
                {selectedOrder.call?.transcript || "No transcript captured."}
              </pre>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function exportActivity(tab: ActivityTab, data: ActivityData) {
  const csv =
    tab === "calls"
      ? toCsv(
          [
            "Restaurant",
            "Started",
            "Source",
            "Caller",
            "Outcome",
            "Length (seconds)",
            "Result",
            "Summary",
          ],
          data.calls.map((c) => [
            c.restaurantName,
            c.started_at,
            c.direction === "test" ? `${c.access_source} (test)` : c.access_source,
            c.customer_phone ?? "",
            c.outcome,
            c.durationSeconds,
            c.produced.join("; "),
            c.summary,
          ]),
        )
      : tab === "orders"
        ? toCsv(
            [
              "Restaurant",
              "Placed",
              "Order",
              "Customer",
              "Phone",
              "Type",
              "Status",
              "Total (AUD)",
              "Source",
            ],
            data.orders.map((o) => [
              o.restaurantName,
              o.created_at,
              o.order_number,
              o.customer_name,
              o.customer_phone,
              o.order_type,
              o.status,
              (o.total_cents / 100).toFixed(2),
              o.source,
            ]),
          )
        : tab === "reservations"
          ? toCsv(
              [
                "Restaurant",
                "Booked",
                "Booking",
                "Guest",
                "Phone",
                "Guests",
                "For",
                "Status",
                "Source",
              ],
              data.reservations.map((r) => [
                r.restaurantName,
                r.created_at,
                r.reservation_number,
                r.customer_name,
                r.customer_phone,
                r.party_size,
                r.reservation_start,
                r.status,
                r.source,
              ]),
            )
          : toCsv(
              ["Restaurant", "Requested", "Caller", "Phone", "Reason", "Status"],
              data.callbacks.map((cb) => [
                cb.restaurantName,
                cb.created_at,
                cb.customer_name,
                cb.customer_phone,
                cb.reason,
                cb.status,
              ]),
            );
  downloadCsv(`3onShift-${tab}.csv`, csv);
}
