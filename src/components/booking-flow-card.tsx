import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  Clock,
  LoaderCircle,
  Moon,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { todayYmdInTimezone } from "@/lib/restaurant-rules";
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
    <div className="flex flex-wrap gap-1.5 pt-1">
      {reservation.managementToken && <Button asChild variant="outline" size="sm"><a href={`/booking-manage?token=${encodeURIComponent(reservation.managementToken)}`} target="_blank" rel="noreferrer">Manage booking</a></Button>}
      <Button
        asChild
        type="button"
        variant="outline"
        size="sm"
        className="h-7 rounded-lg px-2.5 text-[11px]"
      >
        <a href={googleUrl} target="_blank" rel="noreferrer">
          <CalendarPlus className="size-3" /> Google Calendar
        </a>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={downloadIcs}
        className="h-7 rounded-lg px-2.5 text-[11px]"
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
  const [step, setStep] = useState<"date" | "slot" | "details">("date");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);

  const [partySize, setPartySize] = useState(() => Math.max(info.minPartySize ?? 1, Math.min(2, info.maxPartySize)));
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customAnswer, setCustomAnswer] = useState("");
  const [seatingAreaId, setSeatingAreaId] = useState("");
  const minGuests = info.minPartySize ?? 1;
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const [ty = 2026, tm = 1, td = 1] = todayYmdInTimezone(info.timezone).split("-").map(Number);
  const today = new Date(ty, tm - 1, td);
  const maxDate = new Date(today.getTime() + info.advanceDays * 86_400_000);

  async function loadAvailability(day: Date, guests: number) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestIdRef.current;

    setBookingError(null);
    setLoadingSlots(true);
    try {
      const dateStr = toYyyyMmDd(day);
      const res = await fetch(
        `/api/public/widget/availability?slug=${encodeURIComponent(info.slug)}&date=${encodeURIComponent(dateStr)}&partySize=${guests}&seatingAreaId=${encodeURIComponent(seatingAreaId)}`,
        { signal: controller.signal },
      );
      const json = (await res.json()) as { slots?: AvailableSlot[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Could not load time slots");
      if (requestIdRef.current !== reqId) return;
      setSlots(json.slots ?? []);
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

  async function pickDate(day: Date | undefined) {
    if (!day) return;
    setSelectedDate(day);
    setSelectedSlot(null);
    setStep("slot");
    await loadAvailability(day, partySize);
  }

  async function handleGuestsChange(nextGuests: number) {
    setPartySize(nextGuests);
    if (selectedDate && step === "slot") {
      setSelectedSlot(null);
      await loadAvailability(selectedDate, nextGuests);
    }
  }

  async function submitBooking(e: FormEvent) {
    e.preventDefault();
    if (!selectedSlot) return;
    setSubmitting(true);
    setBookingError(null);
    try {
      const res = await fetch("/api/public/widget/book", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug: info.slug,
          callId,
          reservationStart: selectedSlot.iso,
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

  const maxGuests = info.maxPartySize;

  const lunchSlots = slots.filter((s) => s.period === "lunch");
  const dinnerSlots = slots.filter((s) => s.period === "dinner");

  function renderSlotGroup(label: string, group: AvailableSlot[], icon: "sun" | "moon") {
    if (group.length === 0) return null;
    const Icon = icon === "sun" ? Sun : Moon;
    return (
      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <Icon className="size-3" /> {label}
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {group.map((slot) => (
            <button
              key={slot.time}
              type="button"
              onClick={() => {
                setSelectedSlot(slot);
                setPartySize((prev) => Math.min(prev, info.maxPartySize));
                setStep("details");
              }}
              className="flex items-center justify-center gap-1 rounded-xl border bg-background px-2 py-2 text-xs font-medium transition-colors hover:border-foreground/40 hover:bg-muted/50"
            >
              <Clock className="size-3 text-muted-foreground" />
              {slot.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={className ?? "rounded-2xl border bg-card p-3.5 text-sm shadow-sm"}>
      <div className="mb-3 flex items-center justify-between gap-2 border-b pb-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <CalendarDays className="size-3.5" style={{ color: accentColor }} />
          {step === "date" && "1. Select party & date"}
          {step === "slot" && "2. Select a time slot"}
          {step === "details" && "3. Your booking details"}
        </span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel booking"
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Cancel
          </button>
        )}
      </div>

      {step !== "details" && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2">
          <Label htmlFor="booking-party-filter" className="text-xs font-medium">
            Party size
          </Label>
          <select
            id="booking-party-filter"
            value={partySize}
            onChange={(e) => handleGuestsChange(Number(e.target.value))}
            className="h-8 rounded-lg border bg-background px-2.5 text-xs font-medium"
          >
            {Array.from({ length: Math.max(0, info.maxPartySize - minGuests + 1) }, (_, i) => i + minGuests).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "guest" : "guests"}
              </option>
            ))}
          </select>
        </div>
      )}

      {step === "date" && (
        <div className="space-y-3">
        {Boolean(info.seatingAreas?.length) && <div className="space-y-2"><Label htmlFor="guest-seating-area">Seating area</Label><select id="guest-seating-area" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={seatingAreaId} onChange={(e) => setSeatingAreaId(e.target.value)}><option value="">No preference</option>{info.seatingAreas?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></div>}
        <div className="flex justify-center">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={pickDate}
            disabled={(date) => {
              const special = info.specialDates?.find((row) => row.date === toYyyyMmDd(date));
              return date < today || date > maxDate || (special ? special.is_closed : info.closedDays.includes(date.getDay()));
            }}
            className="rounded-xl border p-2 [--cell-size:1.85rem]"
          />
        </div>
        </div>
      )}

      {step === "slot" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">
              {selectedDate?.toLocaleDateString("en-AU", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
            </span>
            <button
              type="button"
              onClick={() => setStep("date")}
              className="inline-flex items-center gap-1 font-medium hover:underline"
              style={{ color: accentColor }}
            >
              <ArrowLeft className="size-3" /> Change date
            </button>
          </div>

          {loadingSlots ? (
            <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
              <LoaderCircle className="mr-2 size-4 animate-spin" style={{ color: accentColor }} />
              Loading times…
            </div>
          ) : slots.length === 0 ? (
            <p className="rounded-xl bg-muted p-3 text-center text-xs text-muted-foreground">
              No available slots for {partySize} {partySize === 1 ? "guest" : "guests"} on this
              date. Try another day or party size.
            </p>
          ) : (
            <div className="space-y-3">
              {renderSlotGroup("Lunch / Afternoon", lunchSlots, "sun")}
              {renderSlotGroup("Dinner / Evening", dinnerSlots, "moon")}
            </div>
          )}
          {bookingError && <p className="text-xs text-destructive">{bookingError}</p>}
        </div>
      )}

      {step === "details" && selectedSlot && (
        <form onSubmit={submitBooking} className="space-y-3">
          <div className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2 text-xs">
            <span className="font-medium">
              {selectedDate?.toLocaleDateString("en-AU", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}{" "}
              · {selectedSlot.label}
            </span>
            <button
              type="button"
              onClick={() => setStep("slot")}
              className="inline-flex items-center gap-1 font-medium hover:underline"
              style={{ color: accentColor }}
            >
              <ArrowLeft className="size-3" /> Change time
            </button>
          </div>

          <div className="grid grid-cols-[90px_1fr] gap-2">
            <div className="space-y-1">
              <Label htmlFor="booking-guests" className="text-xs">
                Guests
              </Label>
              <select
                id="booking-guests"
                value={partySize}
                onChange={(e) => setPartySize(Number(e.target.value))}
                className="h-9 w-full rounded-md border bg-background px-2 text-xs"
              >
                {Array.from({ length: Math.max(0, maxGuests - minGuests + 1) }, (_, i) => i + minGuests).map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "guest" : "guests"}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="booking-name" className="text-xs">
                Your name
              </Label>
              <Input
                id="booking-name"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Alex Rossi"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="booking-phone" className="text-xs">
              Phone number
            </Label>
            <Input
              id="booking-phone"
              required
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="0412 345 678"
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="booking-email" className="text-xs">Email {info.guestEmailRequired ? "" : "(optional)"}</Label>
            <Input id="booking-email" type="email" maxLength={200} required={info.guestEmailRequired} value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
          </div>
          {info.customQuestion && <div className="space-y-1"><Label htmlFor="booking-answer" className="text-xs">{info.customQuestion}</Label><Input id="booking-answer" maxLength={1000} required={info.questionRequired} value={customAnswer} onChange={(e) => setCustomAnswer(e.target.value)} /></div>}
          <div className="space-y-1">
            <Label htmlFor="booking-notes" className="text-xs">
              Notes (optional)
            </Label>
            <Input
              id="booking-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="High chair, window table, allergy…"
              className="h-9 text-xs"
            />
          </div>

          {bookingError && <p className="text-xs text-destructive">{bookingError}</p>}

          <Button
            type="submit"
            disabled={submitting}
            className="h-9 w-full rounded-xl text-xs font-semibold"
            style={{ backgroundColor: accentColor, color: accentText }}
          >
            {submitting && <LoaderCircle className="animate-spin" />}
            {info.requiresApproval ? "Request booking" : "Confirm booking"}
          </Button>
        </form>
      )}
    </div>
  );
}
