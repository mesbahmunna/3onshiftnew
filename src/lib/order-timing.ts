import { isWithinOpeningHours, todayYmdInTimezone, zonedDateTimeToUtc, type OpeningHours } from "./restaurant-rules";

type TimingRestaurant = {
  timezone: string;
  pickup_notice_minutes: number;
  pickup_preparation_minutes: number;
  delivery_eta_minutes: number;
};

/** Find a real opening boundary using local calendar dates, including split and overnight sessions. */
export function nextOrderOpening(after: string, timezone: string, hours: OpeningHours): string | null {
  const afterMs = Date.parse(after);
  const ymd = todayYmdInTimezone(timezone, afterMs);
  const candidates: string[] = [];
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(`${ymd}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + offset);
    const row = hours.find((h) => h.day_of_week === day.getUTCDay());
    if (!row || row.is_closed) continue;
    for (const [open, close] of [[row.open_time, row.close_time], [row.second_open_time, row.second_close_time]]) {
      if (!open || !close || open === close) continue;
      const candidate = zonedDateTimeToUtc(`${day.toISOString().slice(0, 10)}T${open.slice(0, 5)}`, timezone);
      if (Date.parse(candidate) > afterMs && isWithinOpeningHours(candidate, timezone, hours)) candidates.push(candidate);
    }
  }
  return candidates.sort()[0] ?? null;
}

export function checkOrderTime(restaurant: TimingRestaurant, hours: OpeningHours, orderType: "pickup" | "delivery", raw: string | null, nowMs = Date.now()) {
  const requestedAt = raw
    ? /(Z|[+-]\d{2}:\d{2})$/i.test(raw) ? new Date(raw).toISOString() : zonedDateTimeToUtc(raw.slice(0, 16), restaurant.timezone)
    : new Date(nowMs + Math.max(orderType === "delivery" ? restaurant.delivery_eta_minutes : restaurant.pickup_preparation_minutes, restaurant.pickup_notice_minutes + 1) * 60_000).toISOString();
  if (!isWithinOpeningHours(requestedAt, restaurant.timezone, hours)) {
    const nextOpeningAt = nextOrderOpening(new Date(Math.max(Date.parse(requestedAt), nowMs)).toISOString(), restaurant.timezone, hours);
    const opening = nextOpeningAt ? new Intl.DateTimeFormat("en-AU", { timeZone: restaurant.timezone, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(nextOpeningAt)) : null;
    return { available: false, requested_at: requestedAt, next_opening_at: nextOpeningAt,
      message: `The restaurant is closed at that requested ${orderType} time. ${opening ? `It next opens on ${opening}. Please choose a time during opening hours.` : "No opening time is configured in the next seven days; please contact the restaurant to confirm its hours."}` };
  }
  if (Date.parse(requestedAt) < nowMs + restaurant.pickup_notice_minutes * 60_000) {
    return { available: false, requested_at: requestedAt, next_opening_at: null, message: `Please choose a future time and allow at least ${restaurant.pickup_notice_minutes} minutes’ notice.` };
  }
  return { available: true, requested_at: requestedAt, next_opening_at: null, message: `The restaurant is open at the requested ${orderType} time. Keep this time unless the customer changes it.` };
}

export function requireOrderTime(...args: Parameters<typeof checkOrderTime>): string {
  const result = checkOrderTime(...args);
  if (!result.available) throw new Error(result.message);
  return result.requested_at;
}