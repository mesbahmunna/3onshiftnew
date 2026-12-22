import { isWithinOpeningHours, todayYmdInTimezone, type OpeningHours } from "./restaurant-rules";

export type SpecialDate = {
  date: string;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
};

export function bookingHoursForDate(
  date: string,
  hours: OpeningHours,
  specialDates: SpecialDate[],
): OpeningHours {
  const special = specialDates.find((row) => row.date === date);
  if (!special) return hours;
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const base = hours.find((row) => row.day_of_week === day);
  return [
    ...hours.filter((row) => row.day_of_week !== day),
    {
      id: base?.id ?? "special",
      restaurant_id: base?.restaurant_id ?? "",
      created_at: base?.created_at ?? "",
      updated_at: base?.updated_at ?? "",
      day_of_week: day,
      is_closed: special.is_closed,
      open_time: special.open_time,
      close_time: special.close_time,
      second_open_time: null,
      second_close_time: null,
    },
  ];
}

export function validateAdvancedBooking(input: {
  start: string;
  partySize: number;
  minPartySize: number;
  maxPartySize: number;
  noticeMinutes: number;
  timezone: string;
  openingHours: OpeningHours;
  specialDates: SpecialDate[];
  nowMs?: number;
}) {
  const now = input.nowMs ?? Date.now();
  const start = new Date(input.start).getTime();
  if (!Number.isFinite(start) || start <= now || start < now + input.noticeMinutes * 60_000)
    throw new Error(`Please allow at least ${input.noticeMinutes} minutes’ notice.`);
  if (input.partySize < input.minPartySize || input.partySize > input.maxPartySize)
    throw new Error(`Bookings allow ${input.minPartySize} to ${input.maxPartySize} guests.`);
  const date = todayYmdInTimezone(input.timezone, start);
  if (
    !isWithinOpeningHours(
      input.start,
      input.timezone,
      bookingHoursForDate(date, input.openingHours, input.specialDates),
    )
  )
    throw new Error("That reservation time is outside booking hours.");
}

export function canGuestChangeBooking(input: {
  enabled: boolean;
  status: string;
  start: string;
  noticeMinutes: number;
  nowMs?: number;
}) {
  return (
    input.enabled &&
    ["pending", "confirmed"].includes(input.status) &&
    new Date(input.start).getTime() > (input.nowMs ?? Date.now()) + input.noticeMinutes * 60_000
  );
}

// Which statuses a booking may be in before staff move it to the next one.
// Why: a guest may cancel while staff have the list open; an old button must not revive it.
const STAFF_STATUS_SOURCES: Record<string, readonly string[]> = {
  confirmed: ["pending"],
  rejected: ["pending"],
  arrived: ["confirmed"],
  completed: ["arrived"],
  cancelled: ["pending", "confirmed", "arrived"],
};

export function staffStatusSources(next: string): readonly string[] {
  return STAFF_STATUS_SOURCES[next] ?? [];
}

/** Accepts both compact 22-char base64url booking tokens and legacy 64-char hex tokens. */
export const BOOKING_TOKEN_PATTERN = /^([A-Za-z0-9_-]{22}|[a-f0-9]{64})$/;

export type ReservationQuickRange =
  "custom" | "today" | "next_7" | "next_30" | "this_month" | "last_30" | "all_time";

function shiftYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}

/** Resolves a Quick Range preset into inclusive YYYY-MM-DD bounds relative to `todayYmd`. */
export function quickRangeBounds(
  range: ReservationQuickRange,
  todayYmd: string,
): { fromDate: string; toDate: string } {
  if (range === "today") return { fromDate: todayYmd, toDate: todayYmd };
  if (range === "next_7") return { fromDate: todayYmd, toDate: shiftYmd(todayYmd, 7) };
  if (range === "next_30") return { fromDate: todayYmd, toDate: shiftYmd(todayYmd, 30) };
  if (range === "last_30") return { fromDate: shiftYmd(todayYmd, -30), toDate: todayYmd };
  if (range === "this_month") {
    const [y, m] = todayYmd.split("-").map(Number);
    const first = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
    const last = new Date(Date.UTC(y!, m!, 0)).toISOString().slice(0, 10);
    return { fromDate: first, toDate: last };
  }
  return { fromDate: "", toDate: "" };
}

export type FilterableReservation = {
  reservation_start: string;
  party_size: number;
  status: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  reservation_number: string;
  notes: string;
};

export type ReservationFilterInput = {
  fromDate: string;
  toDate: string;
  specificDate: string;
  status: string;
  search?: string;
};

/** Filters reservations by date range / specific date, status, and optional text query in the restaurant timezone. */
export function filterReservations<T extends FilterableReservation>(
  rows: ReadonlyArray<T>,
  filters: ReservationFilterInput,
  timezone: string,
): T[] {
  const q = (filters.search ?? "").trim().toLowerCase();
  const specific = filters.specificDate.trim();
  const from = specific || filters.fromDate.trim();
  const to = specific || filters.toDate.trim();

  return rows.filter((row) => {
    if (filters.status && filters.status !== "all" && row.status !== filters.status) {
      return false;
    }
    if (from || to) {
      const ymd = todayYmdInTimezone(timezone, new Date(row.reservation_start).getTime());
      if (from && ymd < from) return false;
      if (to && ymd > to) return false;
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
}

export function summarizeReservations(
  rows: ReadonlyArray<{ party_size: number; status: string }>,
): {
  totalBookings: number;
  totalGuests: number;
  pending: number;
  cancelled: number;
  rejected: number;
} {
  let totalGuests = 0;
  let pending = 0;
  let cancelled = 0;
  let rejected = 0;
  for (const row of rows) {
    totalGuests += row.party_size;
    if (row.status === "pending") pending += 1;
    else if (row.status === "cancelled") cancelled += 1;
    else if (row.status === "rejected") rejected += 1;
  }
  return {
    totalBookings: rows.length,
    totalGuests,
    pending,
    cancelled,
    rejected,
  };
}
