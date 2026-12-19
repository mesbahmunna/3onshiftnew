import type { Database } from "@/integrations/supabase/types";

export type OpeningHours = Database["public"]["Tables"]["opening_hours"]["Row"][];

export function isWithinOpeningHours(value: string, timezone: string, hours: OpeningHours) {
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const weekday = parts.find((part) => part.type === "weekday")?.value;
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday ?? "");
  const minutes =
    Number(parts.find((part) => part.type === "hour")?.value) * 60 +
    Number(parts.find((part) => part.type === "minute")?.value);
  const toMinutes = (time: string | null) => {
    if (!time) return null;
    const [hour = 0, minute = 0] = time.split(":").map(Number);
    return hour * 60 + minute;
  };
  // A session that closes at or after midnight (17:00–00:00, 17:00–01:00) runs into the next day.
  const sessions = (row: OpeningHours[number] | undefined) =>
    !row || row.is_closed
      ? []
      : [
          [toMinutes(row.open_time), toMinutes(row.close_time)] as const,
          [toMinutes(row.second_open_time), toMinutes(row.second_close_time)] as const,
        ].flatMap(([open, close]) => (open === null || close === null || open === close ? [] : [{ open, close }]));
  const today = sessions(hours.find((item) => item.day_of_week === day));
  const yesterday = sessions(hours.find((item) => item.day_of_week === (day + 6) % 7));
  return (
    today.some(({ open, close }) => (close > open ? minutes >= open && minutes < close : minutes >= open)) ||
    yesterday.some(({ open, close }) => close < open && minutes < close)
  );
}

/** The restaurant's local date and time with its UTC offset, e.g. 2026-12-17T18:50:00+11:00. */
export function localIsoWithOffset(timezone: string, nowMs = Date.now()): string {
  const local = zonedPartsAsUtc(new Date(nowMs), timezone);
  const offsetMinutes = Math.round((local - Math.floor(nowMs / 1000) * 1000) / 60_000);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${new Date(local).toISOString().slice(0, 19)}${sign}${two(Math.floor(abs / 60))}:${two(abs % 60)}`;
}

export function todayYmdInTimezone(timezone: string, nowMs = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(nowMs));
}

export function getClosedDays(hours: OpeningHours): number[] {
  const closed: number[] = [];
  for (let day = 0; day < 7; day++) {
    const row = hours.find((h) => h.day_of_week === day);
    const hasFirst = Boolean(
      row && !row.is_closed && row.open_time && row.close_time && row.close_time !== row.open_time,
    );
    const hasSecond = Boolean(
      row &&
      !row.is_closed &&
      row.second_open_time &&
      row.second_close_time &&
      row.second_close_time !== row.second_open_time,
    );
    if (!hasFirst && !hasSecond) closed.push(day);
  }
  return closed;
}

export function advanceBookingCutoffMs(
  timezone: string,
  advanceDays: number,
  nowMs = Date.now(),
): number {
  const [y = 2026, m = 1, d = 1] = todayYmdInTimezone(timezone, nowMs).split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1, d + Math.max(0, advanceDays)));
  const targetYmd = `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(target.getUTCDate()).padStart(2, "0")}`;
  return new Date(zonedDateTimeToUtc(`${targetYmd}T23:59`, timezone)).getTime() + 59_999;
}

export function getOverlapWindowBounds(startIso: string, slotMinutes: number) {
  const startMs = new Date(startIso).getTime();
  const durationMs = Math.max(15, slotMinutes || 60) * 60_000;
  return {
    windowStart: new Date(startMs - durationMs).toISOString(),
    slotEnd: new Date(startMs + durationMs).toISOString(),
  };
}

function zonedPartsAsUtc(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour"),
    value("minute"),
    value("second"),
  );
}

export function zonedDateTimeToUtc(localDateTime: string, timezone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localDateTime);
  if (!match) throw new Error("Enter a valid local date and time");
  const [, year, month, day, hour, minute] = match;
  const target = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );
  const firstGuess = new Date(target);
  const offset = target - zonedPartsAsUtc(firstGuess, timezone);
  let result = new Date(target + offset);
  const secondAdjustment = target - zonedPartsAsUtc(result, timezone);
  if (secondAdjustment !== 0) result = new Date(result.getTime() + secondAdjustment);
  return result.toISOString();
}
