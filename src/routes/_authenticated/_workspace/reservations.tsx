import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ExternalLink,
  LoaderCircle,
  Plus,
  Search,
  Settings2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeading } from "@/components/app-shell";
import { PlanUpgradeBanner, useServiceGate } from "@/components/plan-feature-gate";
import { useRestaurant } from "@/components/restaurant-provider";
import { useServiceRealtime } from "@/hooks/use-service-realtime";
import {
  createReservation,
  getReservations,
  updateReservationStatus,
} from "@/lib/service.functions";
import { getReservationExtras } from "@/lib/reservation-settings.functions";
import { createGuestManagementLink } from "@/lib/reservation-management.functions";
import { formatDate, formatDateTime } from "@/lib/format";
import { todayYmdInTimezone, zonedDateTimeToUtc } from "@/lib/restaurant-rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";

export const Route = createFileRoute("/_authenticated/_workspace/reservations")({
  head: () => ({
    meta: [
      { title: "Table reservations | 3onShift" },
      {
        name: "description",
        content:
          "View and manage restaurant table reservations made by your AI receptionist and staff.",
      },
      { property: "og:title", content: "Restaurant reservations | 3onShift" },
      {
        property: "og:description",
        content: "Manage upcoming tables, arrivals and booking capacity.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReservationsPage,
});

type FilterTab = "all" | "today" | "upcoming" | "history";

function ReservationsPage() {
  const { restaurant } = useRestaurant();
  if (!restaurant) return null;
  return <ReservationsList restaurant={restaurant} />;
}

function ReservationsList({ restaurant: r }: { restaurant: NonNullable<ReturnType<typeof useRestaurant>["restaurant"]> }) {
  const restaurantId = r.id;
  const reservationGate = useServiceGate("reservations");
  useServiceRealtime(restaurantId);
  const query = useQuery({
    queryKey: ["reservations", restaurantId],
    queryFn: () => getReservations({ data: { restaurantId } }),
  });
  const extras = useQuery({ queryKey: ["reservation-extras", restaurantId], queryFn: () => getReservationExtras({ data: { restaurantId } }) });
  const todayYmd = todayYmdInTimezone(r.timezone);
  const [nowMs] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>("upcoming");
  const [searchText, setSearchText] = useState("");
  const [form, setForm] = useState({
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    customAnswer: "",
    seatingAreaId: "",
    date: todayYmd,
    time: "",
    partySize: Math.max(r.reservation_min_party_size, Math.min(2, r.reservation_max_party_size)),
    notes: "",
  });

  function openNewDialog() {
    setForm({
      customerName: "",
      customerPhone: "",
    customerEmail: "",
    customAnswer: "",
    seatingAreaId: "",
      date: todayYmdInTimezone(r.timezone),
      time: "",
      partySize: Math.max(r.reservation_min_party_size, Math.min(2, r.reservation_max_party_size)),
      notes: "",
    });
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await createReservation({
        data: {
          restaurantId,
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          customerEmail: form.customerEmail,
          customAnswer: form.customAnswer,
          seatingAreaId: form.seatingAreaId || null,
          reservationStart: zonedDateTimeToUtc(`${form.date}T${form.time}`, r.timezone),
          partySize: form.partySize,
          notes: form.notes,
          source: "manual",
        },
      });
      setOpen(false);
      setForm({ customerName: "", customerPhone: "", customerEmail: "", customAnswer: "", seatingAreaId: "", date: "", time: "", partySize: 2, notes: "" });
      await query.refetch();
      toast.success("Reservation added");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add reservation");
    } finally {
      setBusy(false);
    }
  }

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  async function setStatus(
    id: string,
    status: "rejected" | "confirmed" | "arrived" | "completed" | "cancelled",
  ) {
    if (updatingId) return;
    setUpdatingId(id);
    try {
      await updateReservationStatus({ data: { reservationId: id, restaurantId, status } });
      await query.refetch();
      toast.success(`Reservation marked ${status}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update reservation");
      await query.refetch();
    } finally {
      setUpdatingId(null);
    }
  }

  const todayStr = formatDate(new Date().toISOString(), r.timezone);
  const allRows = useMemo(() => query.data ?? [], [query.data]);

  const counts = useMemo(() => {
    let today = 0;
    let upcoming = 0;
    let history = 0;
    let todayCovers = 0;
    for (const row of allRows) {
      const isClosedStatus = ["completed", "cancelled", "rejected"].includes(row.status);
      const rowDay = formatDate(row.reservation_start, r.timezone);
      if (rowDay === todayStr && !["cancelled", "rejected"].includes(row.status)) {
        today += 1;
        todayCovers += row.party_size;
      }
      if (!isClosedStatus) {
        upcoming += 1;
      } else {
        history += 1;
      }
    }
    return { all: allRows.length, today, upcoming, history, todayCovers };
  }, [allRows, r.timezone, todayStr]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return allRows.filter((row) => {
      if (filterTab === "today") {
        if (formatDate(row.reservation_start, r.timezone) !== todayStr) return false;
        if (["cancelled", "rejected"].includes(row.status)) return false;
      } else if (filterTab === "upcoming") {
        if (["completed", "cancelled", "rejected"].includes(row.status)) return false;
      } else if (filterTab === "history") {
        if (row.status !== "completed" && !["cancelled", "rejected"].includes(row.status)) return false;
      }

      if (!q) return true;
      return (
        row.customer_name.toLowerCase().includes(q) ||
        row.customer_phone.toLowerCase().includes(q) ||
        row.customer_email.toLowerCase().includes(q) ||
        row.reservation_number.toLowerCase().includes(q) ||
        row.notes.toLowerCase().includes(q)
      );
    });
  }, [allRows, filterTab, r.timezone, searchText, todayStr]);

  return (
    <>
      <PageHeading
        eyebrow="Front of house"
        title="Reservations"
        description="See upcoming bookings, check party sizes and mark guests as they arrive."
        actions={
          <div className="flex flex-wrap gap-2">
            {reservationGate.allowed && (
              <Button asChild variant="outline" size="sm">
                <a href={`/reserve/${encodeURIComponent(r.slug)}`} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" /> Public booking page
                </a>
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link to="/settings" search={{ tab: "reservations" }}>
                <Settings2 className="size-4" /> Reservation settings
              </Link>
            </Button>
            <Button onClick={openNewDialog} disabled={!reservationGate.allowed}>
              <Plus /> Add reservation
            </Button>
          </div>
        }
      />

      <PlanUpgradeBanner service="reservations" className="mb-6" />

      {allRows.length > 0 && (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-muted p-1">
            {(
              [
                ["upcoming", `Upcoming (${counts.upcoming})`],
                ["today", `Today (${counts.today} · ${counts.todayCovers} guests)`],
                ["all", `All (${counts.all})`],
                ["history", `History (${counts.history})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterTab(key)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  filterTab === key
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search guest, phone, RES-…"
              className="h-9 pl-9 text-sm"
            />
          </div>
        </div>
      )}

      {query.isLoading ? (
        <LoaderCircle className="mx-auto my-20 animate-spin text-primary" />
      ) : filtered.length ? (
        <div className="overflow-hidden rounded-3xl border bg-card shadow-sm">
          <div className="hidden grid-cols-[1.4fr_1.2fr_0.7fr_1fr_1.2fr] gap-4 border-b bg-muted/60 px-5 py-3 text-xs font-bold uppercase tracking-wider text-muted-foreground md:grid">
            <span>Guest</span>
            <span>Date &amp; time</span>
            <span>Party</span>
            <span>Status</span>
            <span>Actions</span>
          </div>
          {filtered.map((reservation) => (
            <div
              key={reservation.id}
              className="grid gap-4 border-b p-5 last:border-0 md:grid-cols-[1.4fr_1.2fr_0.7fr_1fr_1.2fr] md:items-center"
            >
              <div>
                <p className="font-sans text-base font-semibold">{reservation.customer_name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {reservation.customer_phone} · {reservation.reservation_number}
                </p>
                {reservation.customer_email && <p className="mt-1 break-all text-xs text-muted-foreground">{reservation.customer_email}</p>}
                {reservation.custom_answer && <p className="mt-2 text-xs">{reservation.custom_answer}</p>}
                {reservation.seating_area_id && <p className="mt-1 text-xs text-muted-foreground">{extras.data?.areas.find((area) => area.id === reservation.seating_area_id)?.name ?? "Seating area"}</p>}
                {reservation.notes && (
                  <p className="mt-2 text-xs italic text-muted-foreground">{reservation.notes}</p>
                )}
              </div>
              <div className="text-sm">
                <p>{formatDate(reservation.reservation_start, r.timezone)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateTime(reservation.reservation_start, r.timezone).split(", ").pop()}
                </p>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Users className="size-4 text-muted-foreground" /> {reservation.party_size}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-semibold capitalize",
                    ["cancelled", "rejected"].includes(reservation.status)
                      ? "bg-destructive/10 text-destructive"
                      : reservation.status === "confirmed"
                        ? "bg-accent text-accent-foreground"
                        : "bg-secondary text-secondary-foreground",
                  )}
                >
                  {reservation.status}
                </span>
                {!["completed", "cancelled", "rejected"].includes(reservation.status) &&
                  new Date(reservation.reservation_start).getTime() < nowMs - 3_600_000 && (
                    <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning">
                      Past due
                    </span>
                  )}
              </div>
              <div className="flex flex-wrap gap-1">
                {reservation.status === "pending" && <><Button size="sm" variant="outline" disabled={updatingId !== null} onClick={() => setStatus(reservation.id, "confirmed")}>Approve</Button><Button size="sm" variant="ghost" disabled={updatingId !== null} onClick={() => setStatus(reservation.id, "rejected")}>Reject</Button></>}
                {["pending", "confirmed"].includes(reservation.status) && r.reservation_self_service_enabled && <Button size="sm" variant="ghost" onClick={async () => {
                  try { const { token } = await createGuestManagementLink({ data: { restaurantId, reservationId: reservation.id } }); await navigator.clipboard.writeText(new URL(`/booking-manage?token=${encodeURIComponent(token)}`, PHONE_PUBLIC_ORIGIN).href); toast.success("Guest management link copied; previous link replaced"); }
                  catch (error) { toast.error(error instanceof Error ? error.message : "Could not copy link"); }
                }}>Guest link</Button>}
                {reservation.status === "confirmed" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={updatingId !== null} onClick={() => setStatus(reservation.id, "arrived")}
                  >
                    Arrived
                  </Button>
                )}
                {reservation.status === "arrived" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={updatingId !== null} onClick={() => setStatus(reservation.id, "completed")}
                  >
                    Complete
                  </Button>
                )}
                {!["cancelled", "completed", "rejected"].includes(reservation.status) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    disabled={updatingId !== null} onClick={() => setStatus(reservation.id, "cancelled")}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : allRows.length > 0 ? (
        <div className="rounded-3xl border border-dashed bg-card px-6 py-16 text-center">
          <p className="text-sm font-medium">No matching reservations in this view.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => {
              setFilterTab("all");
              setSearchText("");
            }}
          >
            Show all reservations
          </Button>
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed bg-card px-6 py-20 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
            <CalendarDays />
          </span>
          <h2 className="mt-5 text-2xl font-semibold">No reservations yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Phone bookings, website reservations, and staff-added bookings will appear here.
          </p>
          <Button className="mt-5" onClick={openNewDialog}>
            <Plus /> Add the first reservation
          </Button>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Add a reservation</DialogTitle>
            <DialogDescription>
              The restaurant’s booking rules and opening hours are checked before saving.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="reservation-name">Customer name</Label>
                <Input
                  id="reservation-name"
                  required
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reservation-phone">Phone</Label>
                <Input
                  id="reservation-phone"
                  required
                  value={form.customerPhone}
                  onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                  placeholder="+61 400 000 000"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reservation-date">Date</Label>
                <Input
                  id="reservation-date"
                  required
                  type="date"
                  min={todayYmd}
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reservation-time">Time</Label>
                <Input
                  id="reservation-time"
                  required
                  type="time"
                  value={form.time}
                  onChange={(e) => setForm({ ...form, time: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reservation-party">Party size</Label>
                <Input
                  id="reservation-party"
                  required
                  type="number"
                  min={r.reservation_min_party_size}
                  max={r.reservation_max_party_size}
                  value={form.partySize}
                  onChange={(e) => setForm({ ...form, partySize: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="space-y-2"><Label htmlFor="reservation-email">Guest email (optional)</Label><Input id="reservation-email" type="email" maxLength={200} value={form.customerEmail} onChange={(e) => setForm({ ...form, customerEmail: e.target.value })} /></div>
            {r.reservation_custom_question && <div className="space-y-2"><Label htmlFor="reservation-answer">{r.reservation_custom_question}</Label><Input id="reservation-answer" maxLength={1000} value={form.customAnswer} onChange={(e) => setForm({ ...form, customAnswer: e.target.value })} /></div>}
            {r.reservation_seating_enabled && Boolean(extras.data?.areas.some((area) => area.active)) && <div className="space-y-2"><Label htmlFor="staff-seating">Seating area</Label><select id="staff-seating" className="h-9 w-full rounded-md border bg-background px-3" value={form.seatingAreaId} onChange={(e) => setForm({ ...form, seatingAreaId: e.target.value })}><option value="">No preference</option>{extras.data?.areas.filter((area) => area.active).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</select></div>}
            <div className="space-y-2">
              <Label htmlFor="reservation-notes">Notes</Label>
              <Textarea
                id="reservation-notes"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Special occasion, seating request or accessibility notes"
              />
            </div>
            <Button disabled={busy} className="w-full">
              {busy && <LoaderCircle className="animate-spin" />}
              Save reservation
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
