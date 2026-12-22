import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ExternalLink,
  Link2,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeading } from "@/components/app-shell";
import { PlanUpgradeBanner, useServiceGate } from "@/components/plan-feature-gate";
import { useRestaurant } from "@/components/restaurant-provider";
import { SpecialDatesTab } from "@/components/special-dates-tab";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useServiceRealtime } from "@/hooks/use-service-realtime";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";
import { createGuestManagementLink } from "@/lib/reservation-management.functions";
import {
  type ReservationFilterInput,
  type ReservationQuickRange,
  filterReservations,
  quickRangeBounds,
  staffStatusSources,
  summarizeReservations,
} from "@/lib/reservation-rules";
import { getReservationExtras } from "@/lib/reservation-settings.functions";
import { todayYmdInTimezone, zonedDateTimeToUtc } from "@/lib/restaurant-rules";
import {
  createReservation,
  getReservations,
  updateReservationDetails,
  updateReservationStatus,
} from "@/lib/service.functions";
import { cn } from "@/lib/utils";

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

type MainTab = "bookings" | "special_dates";
type StaffNextStatus = "confirmed" | "rejected" | "arrived" | "completed" | "cancelled";

const STAFF_STATUS_OPTIONS: ReadonlyArray<{ value: StaffNextStatus; label: string }> = [
  { value: "confirmed", label: "Confirmed" },
  { value: "arrived", label: "Arrived" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "rejected", label: "Rejected" },
];

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  confirmed: { label: "Confirmed", className: "bg-emerald-500/15 text-emerald-700" },
  pending: { label: "Pending", className: "bg-amber-500/15 text-amber-700" },
  arrived: { label: "Arrived", className: "bg-sky-500/15 text-sky-700" },
  completed: { label: "Completed", className: "bg-secondary text-secondary-foreground" },
  cancelled: { label: "Cancelled", className: "bg-destructive/10 text-destructive" },
  rejected: { label: "Rejected", className: "bg-destructive/10 text-destructive" },
};

function formatTime24(isoString: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: timezone,
  }).format(new Date(isoString));
}

function formatCreatedDate(isoString: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: timezone,
  }).format(new Date(isoString));
}

type BookingFormState = {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customAnswer: string;
  seatingAreaId: string;
  date: string;
  time: string;
  partySize: number;
  notes: string;
};

function ReservationsPage() {
  const { restaurant, role } = useRestaurant();
  if (!restaurant) return null;
  return <ReservationsList restaurant={restaurant} isOwner={role === "owner"} />;
}

function ReservationsList({
  restaurant: r,
  isOwner,
}: {
  restaurant: NonNullable<ReturnType<typeof useRestaurant>["restaurant"]>;
  isOwner: boolean;
}) {
  const restaurantId = r.id;
  const reservationGate = useServiceGate("reservations");
  useServiceRealtime(restaurantId);

  const query = useQuery({
    queryKey: ["reservations", restaurantId],
    queryFn: () => getReservations({ data: { restaurantId } }),
  });
  const extras = useQuery({
    queryKey: ["reservation-extras", restaurantId],
    queryFn: () => getReservationExtras({ data: { restaurantId } }),
  });

  const todayYmd = todayYmdInTimezone(r.timezone);
  const [nowMs] = useState(() => Date.now());
  const [mainTab, setMainTab] = useState<MainTab>("bookings");

  // Filter controls (draft vs applied for Filter / Clear buttons)
  const [quickRange, setQuickRange] = useState<ReservationQuickRange>("all_time");
  const [draftFilters, setDraftFilters] = useState<ReservationFilterInput>({
    fromDate: "",
    toDate: "",
    specificDate: "",
    status: "all",
    search: "",
  });
  const [appliedFilters, setAppliedFilters] = useState<ReservationFilterInput>({
    fromDate: "",
    toDate: "",
    specificDate: "",
    status: "all",
    search: "",
  });

  function handleQuickRangeChange(nextRange: ReservationQuickRange) {
    setQuickRange(nextRange);
    const bounds = quickRangeBounds(nextRange, todayYmdInTimezone(r.timezone));
    const nextDraft: ReservationFilterInput = {
      ...draftFilters,
      fromDate: bounds.fromDate,
      toDate: bounds.toDate,
      specificDate: "",
    };
    setDraftFilters(nextDraft);
    setAppliedFilters(nextDraft);
  }

  function applyFilters(event?: FormEvent) {
    event?.preventDefault();
    setAppliedFilters(draftFilters);
  }

  function clearFilters() {
    const empty: ReservationFilterInput = {
      fromDate: "",
      toDate: "",
      specificDate: "",
      status: "all",
      search: "",
    };
    setQuickRange("all_time");
    setDraftFilters(empty);
    setAppliedFilters(empty);
  }

  // Add / Edit dialog state
  const defaultParty = Math.max(
    r.reservation_min_party_size,
    Math.min(2, r.reservation_max_party_size),
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<BookingFormState>({
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    customAnswer: "",
    seatingAreaId: "",
    date: todayYmd,
    time: "18:00",
    partySize: defaultParty,
    notes: "",
  });

  function openNewDialog() {
    setEditingId(null);
    setForm({
      customerName: "",
      customerPhone: "",
      customerEmail: "",
      customAnswer: "",
      seatingAreaId: "",
      date: todayYmdInTimezone(r.timezone),
      time: "18:00",
      partySize: defaultParty,
      notes: "",
    });
    setDialogOpen(true);
  }

  function openEditDialog(row: NonNullable<typeof query.data>[number]) {
    setEditingId(row.id);
    setForm({
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      customerEmail: row.customer_email ?? "",
      customAnswer: row.custom_answer ?? "",
      seatingAreaId: row.seating_area_id ?? "",
      date: todayYmdInTimezone(r.timezone, new Date(row.reservation_start).getTime()),
      time: formatTime24(row.reservation_start, r.timezone),
      partySize: row.party_size,
      notes: row.notes ?? "",
    });
    setDialogOpen(true);
  }

  async function submitBooking(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const reservationStart = zonedDateTimeToUtc(`${form.date}T${form.time}`, r.timezone);
      if (editingId) {
        await updateReservationDetails({
          data: {
            reservationId: editingId,
            restaurantId,
            customerName: form.customerName,
            customerPhone: form.customerPhone,
            customerEmail: form.customerEmail,
            customAnswer: form.customAnswer,
            seatingAreaId: form.seatingAreaId || null,
            reservationStart,
            partySize: form.partySize,
            notes: form.notes,
          },
        });
        toast.success("Booking updated");
      } else {
        await createReservation({
          data: {
            restaurantId,
            customerName: form.customerName,
            customerPhone: form.customerPhone,
            customerEmail: form.customerEmail,
            customAnswer: form.customAnswer,
            seatingAreaId: form.seatingAreaId || null,
            reservationStart,
            partySize: form.partySize,
            notes: form.notes,
            source: "manual",
          },
        });
        toast.success("Booking added");
      }
      setDialogOpen(false);
      await query.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save booking");
    } finally {
      setBusy(false);
    }
  }

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  async function setStatus(id: string, status: StaffNextStatus) {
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

  const allRows = useMemo(() => query.data ?? [], [query.data]);
  const filtered = useMemo(
    () => filterReservations(allRows, appliedFilters, r.timezone),
    [allRows, appliedFilters, r.timezone],
  );
  const summary = useMemo(() => summarizeReservations(filtered), [filtered]);

  const kpiCards = [
    { label: "TOTAL BOOKINGS", value: summary.totalBookings },
    { label: "TOTAL GUESTS", value: summary.totalGuests },
    { label: "PENDING", value: summary.pending },
    { label: "CANCELLED", value: summary.cancelled },
    { label: "REJECTED", value: summary.rejected },
  ] as const;

  return (
    <>
      <PageHeading
        eyebrow="Front of house"
        title="Reservations"
        description="Manage bookings, capacity, and special holiday dates."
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
          </div>
        }
      />

      <PlanUpgradeBanner service="reservations" className="mb-5" />

      <div className="mb-5 flex flex-wrap items-center gap-2 border-b pb-3">
        {(
          [
            ["bookings", "Bookings"],
            ["special_dates", "Special Dates Settings"],
          ] as const
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            onClick={() => setMainTab(tabId)}
            className={cn(
              "rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
              mainTab === tabId
                ? "bg-sidebar text-sidebar-foreground shadow-sm"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}

        <Button
          type="button"
          size="sm"
          className="ml-auto h-9 bg-sidebar text-sidebar-foreground hover:bg-sidebar/90"
          onClick={openNewDialog}
          disabled={!reservationGate.allowed}
        >
          <Plus className="size-4" />
          Add New Booking
        </Button>
      </div>

      {mainTab === "special_dates" ? (
        <SpecialDatesTab
          restaurantId={restaurantId}
          timezone={r.timezone}
          initialDates={extras.data?.dates ?? []}
          disabled={!reservationGate.allowed}
          readOnly={!isOwner}
          onSaved={() => extras.refetch()}
        />
      ) : (
        <div className="space-y-5">
          {/* Filter bar */}
          <form
            onSubmit={applyFilters}
            className="flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4 shadow-sm"
          >
            <div className="space-y-1">
              <Label htmlFor="filter-from" className="text-xs font-semibold">
                From Date
              </Label>
              <Input
                id="filter-from"
                type="date"
                value={draftFilters.fromDate}
                onChange={(e) => {
                  setQuickRange("custom");
                  setDraftFilters({
                    ...draftFilters,
                    fromDate: e.target.value,
                    specificDate: "",
                  });
                }}
                className="h-9 w-36 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-to" className="text-xs font-semibold">
                To Date
              </Label>
              <Input
                id="filter-to"
                type="date"
                value={draftFilters.toDate}
                onChange={(e) => {
                  setQuickRange("custom");
                  setDraftFilters({
                    ...draftFilters,
                    toDate: e.target.value,
                    specificDate: "",
                  });
                }}
                className="h-9 w-36 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-quick-range" className="text-xs font-semibold">
                Quick Range
              </Label>
              <select
                id="filter-quick-range"
                value={quickRange}
                onChange={(e) => handleQuickRangeChange(e.target.value as ReservationQuickRange)}
                className="h-9 rounded-md border bg-background px-2.5 text-xs font-medium"
              >
                <option value="all_time">All Time</option>
                <option value="custom">Custom</option>
                <option value="today">Today</option>
                <option value="next_7">Next 7 Days</option>
                <option value="next_30">Next 30 Days</option>
                <option value="this_month">This Month</option>
                <option value="last_30">Last 30 Days</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-specific" className="text-xs font-semibold">
                Specific Date
              </Label>
              <Input
                id="filter-specific"
                type="date"
                value={draftFilters.specificDate}
                onChange={(e) => {
                  setQuickRange("custom");
                  setDraftFilters({ ...draftFilters, specificDate: e.target.value });
                }}
                className="h-9 w-36 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-status" className="text-xs font-semibold">
                Status
              </Label>
              <select
                id="filter-status"
                value={draftFilters.status}
                onChange={(e) => {
                  const next = { ...draftFilters, status: e.target.value };
                  setDraftFilters(next);
                  setAppliedFilters(next);
                }}
                className="h-9 rounded-md border bg-background px-2.5 text-xs font-medium"
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="arrived">Arrived</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-search" className="text-xs font-semibold">
                Search
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="filter-search"
                  value={draftFilters.search ?? ""}
                  onChange={(e) => {
                    const next = { ...draftFilters, search: e.target.value };
                    setDraftFilters(next);
                    setAppliedFilters(next);
                  }}
                  placeholder="Name, phone, ID…"
                  className="h-9 w-40 pl-8 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="submit"
                size="sm"
                className="h-9 bg-sidebar text-sidebar-foreground hover:bg-sidebar/90"
              >
                Filter
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9"
                onClick={clearFilters}
              >
                Clear
              </Button>
            </div>
          </form>

          {/* 5 KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {kpiCards.map((card) => (
              <div
                key={card.label}
                className="flex items-baseline justify-between gap-2 rounded-xl border bg-muted/40 px-4 py-3"
              >
                <span className="text-[11px] font-semibold tracking-wider text-muted-foreground">
                  {card.label}
                </span>
                <span className="text-lg font-bold tabular-nums">{card.value}</span>
              </div>
            ))}
          </div>

          {/* Bookings Table */}
          {query.isLoading ? (
            <LoaderCircle className="mx-auto my-20 animate-spin text-primary" />
          ) : filtered.length > 0 ? (
            <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
              <table className="w-full min-w-[68rem] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-sidebar text-sidebar-foreground">
                    <th className="px-3.5 py-3 font-semibold">Booking ID</th>
                    <th className="px-3.5 py-3 font-semibold">Date</th>
                    <th className="px-3.5 py-3 font-semibold">Start Time</th>
                    <th className="px-3.5 py-3 font-semibold">Guests</th>
                    <th className="px-3.5 py-3 font-semibold">Notes</th>
                    <th className="px-3.5 py-3 font-semibold">Customer Name</th>
                    <th className="px-3.5 py-3 font-semibold">Phone</th>
                    <th className="px-3.5 py-3 font-semibold">Email</th>
                    <th className="px-3.5 py-3 font-semibold">Status</th>
                    <th className="px-3.5 py-3 font-semibold">Created Date</th>
                    <th className="px-3.5 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((reservation) => {
                    const ymd = todayYmdInTimezone(
                      r.timezone,
                      new Date(reservation.reservation_start).getTime(),
                    );
                    const startTime = formatTime24(reservation.reservation_start, r.timezone);
                    const createdLabel = formatCreatedDate(reservation.created_at, r.timezone);
                    const areaName = reservation.seating_area_id
                      ? extras.data?.areas.find((a) => a.id === reservation.seating_area_id)?.name
                      : null;
                    const noteParts = [
                      reservation.notes,
                      reservation.custom_answer,
                      areaName ? `Area: ${areaName}` : "",
                    ].filter(Boolean);
                    const badge = STATUS_BADGE[reservation.status] ?? {
                      label: reservation.status,
                      className: "bg-secondary text-secondary-foreground",
                    };
                    const isPastDue =
                      !["completed", "cancelled", "rejected"].includes(reservation.status) &&
                      new Date(reservation.reservation_start).getTime() < nowMs - 3_600_000;
                    const allowedNext = STAFF_STATUS_OPTIONS.filter((opt) =>
                      staffStatusSources(opt.value).includes(reservation.status),
                    );

                    return (
                      <tr key={reservation.id} className="align-top hover:bg-muted/30">
                        <td className="px-3.5 py-3 font-medium whitespace-nowrap">
                          {reservation.reservation_number}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">{ymd}</td>
                        <td className="px-3.5 py-3 whitespace-nowrap">{startTime}</td>
                        <td className="px-3.5 py-3 tabular-nums">{reservation.party_size}</td>
                        <td className="max-w-[14rem] px-3.5 py-3 text-muted-foreground">
                          <span className="line-clamp-3">{noteParts.join(" · ") || "—"}</span>
                        </td>
                        <td className="px-3.5 py-3 font-medium">{reservation.customer_name}</td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          {reservation.customer_phone}
                        </td>
                        <td className="max-w-[12rem] break-all px-3.5 py-3 text-muted-foreground">
                          {reservation.customer_email || "—"}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                badge.className,
                              )}
                            >
                              {badge.label}
                            </span>
                            {isPastDue && (
                              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                Past due
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap text-muted-foreground">
                          {createdLabel}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex flex-col items-start gap-1.5">
                            {allowedNext.length > 0 && (
                              <select
                                aria-label={`Update status for ${reservation.reservation_number}`}
                                value=""
                                disabled={updatingId !== null}
                                onChange={(e) => {
                                  const next = e.target.value as StaffNextStatus | "";
                                  if (next) void setStatus(reservation.id, next);
                                }}
                                className="h-7 w-28 rounded border bg-background px-1.5 text-[11px] font-medium"
                              >
                                <option value="">{badge.label}</option>
                                {allowedNext.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditDialog(reservation)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-foreground underline-offset-2 hover:underline"
                              >
                                <Pencil className="size-3" />
                                Edit Details
                              </button>
                              {["pending", "confirmed"].includes(reservation.status) &&
                                r.reservation_self_service_enabled && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const { token } = await createGuestManagementLink({
                                          data: { restaurantId, reservationId: reservation.id },
                                        });
                                        await navigator.clipboard.writeText(
                                          new URL(
                                            `/booking-manage?token=${encodeURIComponent(token)}`,
                                            PHONE_PUBLIC_ORIGIN,
                                          ).href,
                                        );
                                        toast.success(
                                          "Guest management link copied; previous link replaced",
                                        );
                                      } catch (error) {
                                        toast.error(
                                          error instanceof Error
                                            ? error.message
                                            : "Could not copy link",
                                        );
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                                  >
                                    <Link2 className="size-3" />
                                    Link
                                  </button>
                                )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : allRows.length > 0 ? (
            <div className="rounded-3xl border border-dashed bg-card px-6 py-16 text-center">
              <p className="text-sm font-medium">No matching reservations for these filters.</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={clearFilters}
              >
                Clear filters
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
              <Button className="mt-5" onClick={openNewDialog} disabled={!reservationGate.allowed}>
                <Plus /> Add New Booking
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Booking Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {editingId ? "Edit Booking Details" : "Add New Booking"}
            </DialogTitle>
            <DialogDescription>
              The restaurant’s booking rules, special dates, and capacity are checked when saving
              date, time, or guest count changes.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitBooking} className="space-y-4">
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
                  min={editingId ? undefined : todayYmd}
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
                <Label htmlFor="reservation-party">Guests</Label>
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
              <div className="space-y-2">
                <Label htmlFor="reservation-email">
                  Email <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="reservation-email"
                  required
                  type="email"
                  maxLength={200}
                  value={form.customerEmail}
                  onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                  placeholder="guest@example.com.au"
                />
              </div>
            </div>
            {r.reservation_custom_question && (
              <div className="space-y-2">
                <Label htmlFor="reservation-answer">{r.reservation_custom_question}</Label>
                <Input
                  id="reservation-answer"
                  maxLength={1000}
                  value={form.customAnswer}
                  onChange={(e) => setForm({ ...form, customAnswer: e.target.value })}
                />
              </div>
            )}
            {r.reservation_seating_enabled &&
              Boolean(extras.data?.areas.some((area) => area.active)) && (
                <div className="space-y-2">
                  <Label htmlFor="staff-seating">Seating area</Label>
                  <select
                    id="staff-seating"
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={form.seatingAreaId}
                    onChange={(e) => setForm({ ...form, seatingAreaId: e.target.value })}
                  >
                    <option value="">No preference</option>
                    {extras.data?.areas
                      .filter((area) => area.active)
                      .map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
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
              {editingId ? "Save Changes" : "Save Booking"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
