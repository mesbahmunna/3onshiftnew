import { isWithinOpeningHours, todayYmdInTimezone, type OpeningHours } from "./restaurant-rules";

export type SpecialDate = { date: string; is_closed: boolean; open_time: string | null; close_time: string | null };

export function bookingHoursForDate(date: string, hours: OpeningHours, specialDates: SpecialDate[]): OpeningHours {
  const special = specialDates.find((row) => row.date === date);
  if (!special) return hours;
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const base = hours.find((row) => row.day_of_week === day);
  return [...hours.filter((row) => row.day_of_week !== day), {
    id: base?.id ?? "special", restaurant_id: base?.restaurant_id ?? "",
    created_at: base?.created_at ?? "", updated_at: base?.updated_at ?? "",
    day_of_week: day, is_closed: special.is_closed,
    open_time: special.open_time, close_time: special.close_time,
    second_open_time: null, second_close_time: null,
  }];
}

export function validateAdvancedBooking(input: {
  start: string; partySize: number; minPartySize: number; maxPartySize: number;
  noticeMinutes: number; timezone: string; openingHours: OpeningHours;
  specialDates: SpecialDate[]; nowMs?: number;
}) {
  const now = input.nowMs ?? Date.now();
  const start = new Date(input.start).getTime();
  if (!Number.isFinite(start) || start <= now || start < now + input.noticeMinutes * 60_000)
    throw new Error(`Please allow at least ${input.noticeMinutes} minutes’ notice.`);
  if (input.partySize < input.minPartySize || input.partySize > input.maxPartySize)
    throw new Error(`Bookings allow ${input.minPartySize} to ${input.maxPartySize} guests.`);
  const date = todayYmdInTimezone(input.timezone, start);
  if (!isWithinOpeningHours(input.start, input.timezone, bookingHoursForDate(date, input.openingHours, input.specialDates)))
    throw new Error("That reservation time is outside booking hours.");
}

export function canGuestChangeBooking(input: { enabled: boolean; status: string; start: string; noticeMinutes: number; nowMs?: number }) {
  return input.enabled && ["pending", "confirmed"].includes(input.status)
    && new Date(input.start).getTime() > (input.nowMs ?? Date.now()) + input.noticeMinutes * 60_000;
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
