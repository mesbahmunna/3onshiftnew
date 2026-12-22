import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { todayYmdInTimezone } from "@/lib/restaurant-rules";
import { cn } from "@/lib/utils";
import { contrastTextColor, normaliseHexColor } from "@/lib/widget-theme";
import {
  buildBookingIcsContent,
  buildGoogleCalendarUrl,
  type AvailableSlot,
} from "@/lib/widget-booking";

export type BookingWidgetInfo = {
  slug: string;
  timezone: string;
  maxPartySize: number;
  advanceDays: number;
  closedDays: number[];
  minPartySize?: number;
  requiresApproval?: boolean;
  guestEmailRequired?: boolean;
  customQuestion?: string;
  questionRequired?: boolean;
  seatingAreas?: Array<{ id: string; name: string; capacity: number }>;
  specialDates?: Array<{ date: string; is_closed: boolean }>;
};

export type ConfirmedReservation = {
  id: string;
  reservation_number: string;
  reservation_start: string;
  party_size: number;
  customer_name: string;
  status: string;
  managementToken?: string | undefined;
};

function toYyyyMmDd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

export function BookingStepIndicator({
  step,
  accentColor,
  accentText,
  thirdLabel = "Confirmed",
}: {
  step: 1 | 2 | 3;
  accentColor?: string | undefined;
  accentText?: string | undefined;
  thirdLabel?: string | undefined;
}) {
  const activeBg = normaliseHexColor(accentColor, "#0d1424");
  const activeFg = accentText || contrastTextColor(activeBg);
  const steps: Array<{ num: 1 | 2 | 3; label: string }> = [
    { num: 1, label: "Date" },
    { num: 2, label: "Details" },
    { num: 3, label: thirdLabel },
  ];

  return (
    <nav
      aria-label="Booking steps"
      className="mx-auto mb-3 flex w-full max-w-[420px] items-center justify-center gap-2.5 px-1"
    >
      {steps.map((item, idx) => {
        const isDone = step > item.num || (step === 3 && item.num === 3);
        const isCurrent = step === item.num;
        return (
          <Fragment key={item.num}>
            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
                  isCurrent || isDone ? "shadow-xs" : "border bg-muted/60 text-muted-foreground",
                )}
                style={
                  isCurrent || isDone ? { backgroundColor: activeBg, color: activeFg } : undefined
                }
              >
                {isDone && !isCurrent ? (
                  <Check className="size-3.5" />
                ) : isCurrent && step === 3 ? (
                  <Check className="size-3.5" />
                ) : (
                  item.num
                )}
              </span>
              <span
                className={cn(
                  "whitespace-nowrap text-xs font-semibold",
                  isCurrent || isDone ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {item.label}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div
                className={cn(
                  "h-px w-8 shrink-0 transition-colors sm:w-10",
                  step > item.num ? "bg-foreground/35" : "bg-border",
                )}
              />
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}

export function ReservationCalendarActions({
  restaurantName,
  reservation,
}: {
  restaurantName: string;
  reservation: ConfirmedReservation;
}) {
  const googleUrl = buildGoogleCalendarUrl({
    restaurantName,
    reservationNumber: reservation.reservation_number,
    reservationStart: reservation.reservation_start,
    partySize: reservation.party_size,
  });

  function downloadIcs() {
    const content = buildBookingIcsContent({
      restaurantName,
      reservationNumber: reservation.reservation_number,
      reservationStart: reservation.reservation_start,
      partySize: reservation.party_size,
      customerName: reservation.customer_name,
    });
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${reservation.reservation_number.toLowerCase()}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
      {reservation.managementToken && (
        <Button asChild variant="outline" size="sm" className="h-8 rounded-lg px-3 text-xs">
          <a
            href={`/booking-manage?token=${encodeURIComponent(reservation.managementToken)}`}
            target="_blank"
            rel="noreferrer"
          >
            Manage booking
          </a>
        </Button>
      )}
      <Button
        asChild
        type="button"
        variant="outline"
        size="sm"
        className="h-8 rounded-lg px-3 text-xs"
      >
        <a href={googleUrl} target="_blank" rel="noreferrer">
          <CalendarPlus className="size-3.5" /> Google Calendar
        </a>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={downloadIcs}
        className="h-8 rounded-lg px-3 text-xs"
      >
        Download .ics
      </Button>
    </div>
  );
}

export function BookingFlowCard({
  info,
  callId,
  accentColor,
  accentText,
  onCancel,
  onConfirmed,
  className,
}: {
  info: BookingWidgetInfo;
  callId?: string | undefined;
  accentColor: string;
  accentText: string;
  onCancel?: (() => void) | undefined;
  onConfirmed: (reservation: ConfirmedReservation) => void;
  className?: string | undefined;
}) {
  const todayYmd = todayYmdInTimezone(info.timezone);
  const [ty = 2026, tm = 1, td = 1] = todayYmd.split("-").map(Number);
  const today = useMemo(() => new Date(ty, tm - 1, td), [ty, tm, td]);
  const maxDate = useMemo(
    () => new Date(ty, tm - 1, td + info.advanceDays),
    [ty, tm, td, info.advanceDays],
  );
  const maxYmd = useMemo(() => toYyyyMmDd(maxDate), [maxDate]);

  function isDateDisabled(date: Date): boolean {
    const ymd = toYyyyMmDd(date);
    if (ymd < todayYmd || ymd > maxYmd) return true;
    const special = info.specialDates?.find((row) => row.date === ymd);
    return special ? special.is_closed : info.closedDays.includes(date.getDay());
  }

  const initialDate = useMemo(() => {
    for (let offset = 0; offset <= Math.min(info.advanceDays, 60); offset += 1) {
      const candidate = new Date(ty, tm - 1, td + offset);
      if (!isDateDisabled(candidate)) return candidate;
    }
    return today;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ty, tm, td, info.advanceDays, info.closedDays, info.specialDates]);

  const [step, setStep] = useState<1 | 2>(1);
  const [viewMonth, setViewMonth] = useState(
    () => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState<Date>(initialDate);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlotIso, setSelectedSlotIso] = useState("");

  const minGuests = info.minPartySize ?? 1;
  const maxGuests = info.maxPartySize;
  const [partySize, setPartySize] = useState(() => Math.max(minGuests, Math.min(1, maxGuests)));
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customAnswer, setCustomAnswer] = useState("");
  const [seatingAreaId, setSeatingAreaId] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const userPickedDateRef = useRef(false);
  const autoAdvanceTriesRef = useRef(0);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function loadAvailability(day: Date, guests: number, areaId: string) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestIdRef.current;

    setBookingError(null);
    setLoadingSlots(true);
    try {
      const dateStr = toYyyyMmDd(day);
      const res = await fetch(
        `/api/public/widget/availability?slug=${encodeURIComponent(info.slug)}&date=${encodeURIComponent(dateStr)}&partySize=${guests}&seatingAreaId=${encodeURIComponent(areaId)}`,
        { signal: controller.signal },
      );
      const json = (await res.json()) as { slots?: AvailableSlot[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Could not load time slots");
      if (requestIdRef.current !== reqId) return;
      const loadedSlots = json.slots ?? [];
      setSlots(loadedSlots);

      // If today has no remaining slots on initial load, advance up to 7 open days to find the first bookable date.
      if (
        !userPickedDateRef.current &&
        loadedSlots.length === 0 &&
        autoAdvanceTriesRef.current < 7
      ) {
        for (let offset = 1; offset <= 14; offset += 1) {
          const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset);
          if (!isDateDisabled(candidate)) {
            autoAdvanceTriesRef.current += 1;
            setSelectedDate(candidate);
            setViewMonth(new Date(candidate.getFullYear(), candidate.getMonth(), 1));
            break;
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (requestIdRef.current !== reqId) return;
      setSlots([]);
      setBookingError(err instanceof Error ? err.message : "Could not load time slots");
    } finally {
      if (requestIdRef.current === reqId) {
        setLoadingSlots(false);
      }
    }
  }

  useEffect(() => {
    void loadAvailability(selectedDate, partySize, seatingAreaId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, partySize, seatingAreaId, info.slug]);

  function handleSelectDate(day: Date) {
    userPickedDateRef.current = true;
    setSelectedDate(day);
    setSelectedSlotIso("");
  }

  async function submitBooking(e: FormEvent) {
    e.preventDefault();
    if (!selectedSlotIso) {
      setBookingError("Please select an available time slot.");
      return;
    }
    setSubmitting(true);
    setBookingError(null);
    try {
      const res = await fetch("/api/public/widget/book", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug: info.slug,
          callId,
          reservationStart: selectedSlotIso,
          partySize,
          customerName,
          customerPhone,
          customerEmail,
          customAnswer,
          seatingAreaId: seatingAreaId || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { reservation?: ConfirmedReservation; error?: string };
      if (!res.ok || !json.reservation) {
        throw new Error(json.error || "Could not confirm booking");
      }
      onConfirmed(json.reservation);
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : "Could not confirm booking");
    } finally {
      setSubmitting(false);
    }
  }

  // Build calendar cells for viewMonth
  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

    return Array.from({ length: totalCells }, (_, idx) => {
      const date = new Date(year, month, 1 - startWeekday + idx);
      const inCurrentMonth = date.getMonth() === month;
      return { date, inCurrentMonth };
    });
  }, [viewMonth]);

  const monthLabel = viewMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const canGoPrevMonth =
    viewMonth.getFullYear() > today.getFullYear() ||
    (viewMonth.getFullYear() === today.getFullYear() && viewMonth.getMonth() > today.getMonth());
  const canGoNextMonth =
    viewMonth.getFullYear() < maxDate.getFullYear() ||
    (viewMonth.getFullYear() === maxDate.getFullYear() &&
      viewMonth.getMonth() < maxDate.getMonth());

  const selectedYmd = toYyyyMmDd(selectedDate);
  const selectedDateLabel = selectedDate.toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const brandBg = normaliseHexColor(accentColor, "#0d1424");
  const brandFg = accentText || contrastTextColor(brandBg);
  const brandLinkColor = brandFg === "#ffffff" ? brandBg : undefined;
  const buttonStyle = { backgroundColor: brandBg, color: brandFg };
  const thirdStepLabel = info.requiresApproval ? "Submitted" : "Confirmed";

  if (step === 1) {
    return (
      <div className={cn("w-full", className)}>
        <BookingStepIndicator
          step={1}
          accentColor={brandBg}
          accentText={brandFg}
          thirdLabel={thirdStepLabel}
        />

        {/* Step 1: SELECT DATE Calendar Card */}
        <div className="mx-auto w-full max-w-[420px] rounded-2xl border bg-card p-4 shadow-sm">
          <div
            className="rounded-xl px-4 py-3"
            style={{ backgroundColor: brandBg, color: brandFg }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider opacity-75">
              SELECT DATE
            </p>
            <p className="mt-0.5 text-xl font-bold tracking-tight">{monthLabel}</p>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              disabled={!canGoPrevMonth}
              onClick={() =>
                setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))
              }
              aria-label="Previous month"
              className="flex size-8 items-center justify-center rounded-lg border bg-background text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-sm font-bold text-foreground">{monthLabel}</span>
            <button
              type="button"
              disabled={!canGoNextMonth}
              onClick={() =>
                setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))
              }
              aria-label="Next month"
              className="flex size-8 items-center justify-center rounded-lg border bg-background text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1 text-[11px] font-semibold text-muted-foreground">
                {day}
              </div>
            ))}

            {calendarDays.map(({ date, inCurrentMonth }) => {
              const ymd = toYyyyMmDd(date);
              const disabled = !inCurrentMonth || isDateDisabled(date);
              const isSelected = inCurrentMonth && ymd === selectedYmd;

              if (!inCurrentMonth) {
                return (
                  <div
                    key={ymd}
                    className="flex h-10 items-center justify-center text-xs text-muted-foreground/35"
                  >
                    {date.getDate()}
                  </div>
                );
              }

              return (
                <button
                  key={ymd}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectDate(date)}
                  aria-label={ymd}
                  aria-pressed={isSelected}
                  style={isSelected ? { backgroundColor: brandBg, color: brandFg } : undefined}
                  className={cn(
                    "flex h-10 items-center justify-center rounded-lg text-sm transition-colors",
                    isSelected
                      ? "font-bold shadow-sm"
                      : disabled
                        ? "cursor-not-allowed text-muted-foreground/45 line-through"
                        : "bg-muted/50 font-semibold text-foreground hover:bg-muted",
                  )}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 border-t pt-3">
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">Selected date</p>
              <p className="truncate text-xs font-semibold text-foreground">{selectedDateLabel}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {onCancel && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onCancel}
                  className="h-9 rounded-lg px-3 text-xs font-semibold"
                >
                  Cancel
                </Button>
              )}
              <Button
                type="button"
                disabled={isDateDisabled(selectedDate)}
                onClick={() => {
                  setBookingError(null);
                  setStep(2);
                }}
                className="h-9 rounded-lg px-5 text-xs font-semibold"
                style={buttonStyle}
              >
                Continue
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("w-full", className)}>
      <BookingStepIndicator
        step={2}
        accentColor={brandBg}
        accentText={brandFg}
        thirdLabel={thirdStepLabel}
      />

      {/* Step 2: Reserve a Table Form Card */}
      <form
        onSubmit={submitBooking}
        className="mx-auto w-full max-w-[420px] rounded-2xl border bg-card p-4 shadow-sm sm:p-5"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-sans text-xl font-bold tracking-tight text-foreground">
            Reserve a Table
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setBookingError(null);
                setStep(1);
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <ChevronLeft className="size-3.5" />
              Back
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border bg-muted/35 px-3 py-2 text-xs">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <CalendarDays className="size-3.5 text-muted-foreground" />
            {selectedDateLabel}
          </span>
          <button
            type="button"
            onClick={() => {
              setBookingError(null);
              setStep(1);
            }}
            style={brandLinkColor ? { color: brandLinkColor } : undefined}
            className="font-semibold text-primary hover:underline"
          >
            Change date
          </button>
        </div>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="booking-guests" className="text-xs font-semibold">
                Total Guests <span className="text-destructive">*</span>
              </Label>
              <select
                id="booking-guests"
                value={partySize}
                onChange={(e) => {
                  setPartySize(Number(e.target.value));
                  setSelectedSlotIso("");
                }}
                className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
              >
                {Array.from(
                  { length: Math.max(0, maxGuests - minGuests + 1) },
                  (_, i) => i + minGuests,
                ).map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "Guest" : "Guests"}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="booking-slot" className="text-xs font-semibold">
                Available Time Slot <span className="text-destructive">*</span>
              </Label>
              <select
                id="booking-slot"
                required
                disabled={loadingSlots}
                value={selectedSlotIso}
                onChange={(e) => setSelectedSlotIso(e.target.value)}
                className="h-10 w-full rounded-lg border bg-background px-3 text-sm disabled:opacity-60"
              >
                <option value="">
                  {loadingSlots
                    ? "Loading available times…"
                    : slots.length === 0
                      ? "No time slots available"
                      : "Please select a time slot."}
                </option>
                {slots.map((slot) => (
                  <option key={slot.iso} value={slot.iso}>
                    {slot.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!loadingSlots && slots.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No times available for {partySize} {partySize === 1 ? "guest" : "guests"} on{" "}
              {selectedDateLabel}.{" "}
              <button
                type="button"
                onClick={() => setStep(1)}
                style={brandLinkColor ? { color: brandLinkColor } : undefined}
                className="font-semibold text-primary hover:underline"
              >
                Pick another date
              </button>
            </p>
          )}

          {Boolean(info.seatingAreas?.length) && (
            <div className="space-y-1.5">
              <Label htmlFor="guest-seating-area" className="text-xs font-semibold">
                Seating Area
              </Label>
              <select
                id="guest-seating-area"
                className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
                value={seatingAreaId}
                onChange={(e) => {
                  setSeatingAreaId(e.target.value);
                  setSelectedSlotIso("");
                }}
              >
                <option value="">No preference</option>
                {info.seatingAreas?.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="booking-name" className="text-xs font-semibold">
                Your Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="booking-name"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your name"
                className="h-10 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="booking-phone" className="text-xs font-semibold">
                Your Phone Number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="booking-phone"
                required
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="e.g. 0412 345 678"
                className="h-10 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="booking-email" className="text-xs font-semibold">
              Your Email{" "}
              {info.guestEmailRequired ? (
                <span className="text-destructive">*</span>
              ) : (
                <span className="font-normal text-muted-foreground">(optional)</span>
              )}
            </Label>
            <Input
              id="booking-email"
              type="email"
              maxLength={200}
              required={info.guestEmailRequired}
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="e.g. name@example.com.au"
              className="h-10 text-sm"
            />
          </div>

          {info.customQuestion && (
            <div className="space-y-1.5">
              <Label htmlFor="booking-answer" className="text-xs font-semibold">
                {info.customQuestion}{" "}
                {info.questionRequired && <span className="text-destructive">*</span>}
              </Label>
              <Input
                id="booking-answer"
                maxLength={1000}
                required={info.questionRequired}
                value={customAnswer}
                onChange={(e) => setCustomAnswer(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="booking-notes" className="text-xs font-semibold">
              Additional Information
            </Label>
            <Textarea
              id="booking-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Special requests, dietary notes, etc."
              className="text-sm"
            />
          </div>

          {bookingError && <p className="text-xs font-medium text-destructive">{bookingError}</p>}

          <Button
            type="submit"
            disabled={submitting || loadingSlots}
            className="h-11 w-full rounded-xl text-sm font-semibold"
            style={buttonStyle}
          >
            {submitting && <LoaderCircle className="size-4 animate-spin" />}
            {info.requiresApproval ? "Request Table Reservation" : "Confirm Table Reservation"}
          </Button>
        </div>
      </form>
    </div>
  );
}
