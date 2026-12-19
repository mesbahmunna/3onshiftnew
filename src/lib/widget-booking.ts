import {
  advanceBookingCutoffMs,
  zonedDateTimeToUtc,
  type OpeningHours,
} from "@/lib/restaurant-rules";

export type SlotPeriod = "lunch" | "dinner";

export type AvailableSlot = {
  time: string; // "18:00"
  label: string; // "6:00 PM"
  iso: string;
  remainingCapacity: number;
  period: SlotPeriod;
};

function parseHHMM(raw: string | null): number | null {
  if (!raw) return null;
  const parts = raw.split(":").map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  const [hour, minute] = parts;
  if (hour === undefined || minute === undefined) return null;
  return hour * 60 + minute;
}

function formatHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function format12Hour(minutes: number): string {
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function dayOfWeekForDate(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (y === undefined || m === undefined || d === undefined) return -1;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function computeAvailableSlots(input: {
  date: string; // YYYY-MM-DD
  timezone: string;
  openingHours: OpeningHours;
  slotMinutes: number;
  capacity: number;
  advanceDays: number;
  existingReservations: Array<{ reservation_start: string; party_size: number }>;
  partySize?: number | undefined;
  noticeMinutes?: number | undefined;
  nowMs?: number | undefined;
}): AvailableSlot[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return [];

  const dow = dayOfWeekForDate(input.date);
  const row = input.openingHours.find((h) => h.day_of_week === dow);
  if (!row || row.is_closed) return [];

  const intervals: Array<{ start: number; end: number }> = [];
  const open1 = parseHHMM(row.open_time);
  const close1 = parseHHMM(row.close_time);
  if (open1 !== null && close1 !== null && close1 > open1) {
    intervals.push({ start: open1, end: close1 });
  }
  const open2 = parseHHMM(row.second_open_time);
  const close2 = parseHHMM(row.second_close_time);
  if (open2 !== null && close2 !== null && close2 > open2) {
    intervals.push({ start: open2, end: close2 });
  }
  if (!intervals.length) return [];

  const step = Math.max(15, Math.min(120, input.slotMinutes || 30));
  const now = input.nowMs ?? Date.now();
  const minNoticeMs = Math.max(0, input.noticeMinutes ?? 10) * 60_000;
  const maxAllowed = advanceBookingCutoffMs(input.timezone, input.advanceDays, now);
  const slotDurationMs = Math.max(15, input.slotMinutes || 60) * 60_000;
  const requiredSeats = Math.max(1, input.partySize ?? 1);

  const existingParsed = input.existingReservations.map((r) => ({
    startMs: new Date(r.reservation_start).getTime(),
    partySize: r.party_size,
  }));

  const slots: AvailableSlot[] = [];
  const seen = new Set<string>();

  for (const interval of intervals) {
    for (let mins = interval.start; mins < interval.end; mins += step) {
      const hhmm = formatHHMM(mins);
      if (seen.has(hhmm)) continue;
      seen.add(hhmm);

      const iso = zonedDateTimeToUtc(`${input.date}T${hhmm}`, input.timezone);
      const startMs = new Date(iso).getTime();
      if (startMs <= now || startMs < now + minNoticeMs || startMs > maxAllowed) continue;

      const slotEndMs = startMs + slotDurationMs;
      const bookedGuests = existingParsed
        .filter((r) => r.startMs < slotEndMs && r.startMs + slotDurationMs > startMs)
        .reduce((sum, r) => sum + r.partySize, 0);

      const remaining = Math.max(0, input.capacity - bookedGuests);
      if (remaining >= requiredSeats) {
        slots.push({
          time: hhmm,
          label: format12Hour(mins),
          iso,
          remainingCapacity: remaining,
          period: mins < 16 * 60 ? "lunch" : "dinner",
        });
      }
    }
  }

  return slots;
}

function formatCalendarStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function buildGoogleCalendarUrl(input: {
  restaurantName: string;
  reservationNumber: string;
  reservationStart: string;
  partySize: number;
  durationMinutes?: number | undefined;
}): string {
  const start = new Date(input.reservationStart);
  const end = new Date(start.getTime() + Math.max(30, input.durationMinutes ?? 90) * 60_000);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Table Reservation · ${input.restaurantName}`,
    dates: `${formatCalendarStamp(start)}/${formatCalendarStamp(end)}`,
    details: `Reservation ${input.reservationNumber} for ${input.partySize} ${input.partySize === 1 ? "guest" : "guests"}.`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildBookingIcsContent(input: {
  restaurantName: string;
  reservationNumber: string;
  reservationStart: string;
  partySize: number;
  customerName: string;
  durationMinutes?: number | undefined;
}): string {
  const start = new Date(input.reservationStart);
  const end = new Date(start.getTime() + Math.max(30, input.durationMinutes ?? 90) * 60_000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//3onShift//Table Reservation//EN",
    "BEGIN:VEVENT",
    `UID:${input.reservationNumber}@dineline`,
    `DTSTAMP:${formatCalendarStamp(new Date())}`,
    `DTSTART:${formatCalendarStamp(start)}`,
    `DTEND:${formatCalendarStamp(end)}`,
    `SUMMARY:${escapeIcsText(`Table Reservation · ${input.restaurantName}`)}`,
    `DESCRIPTION:${escapeIcsText(`Reservation ${input.reservationNumber} for ${input.customerName} (${input.partySize} ${input.partySize === 1 ? "guest" : "guests"}).`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n");
}
