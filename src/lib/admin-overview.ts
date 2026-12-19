// Pure rules for the admin Overview: date ranges, comparisons and the setup funnel.

export const OVERVIEW_PERIODS = ["today", "7d", "30d", "90d"] as const;
export type OverviewPeriod = (typeof OVERVIEW_PERIODS)[number];
export const OVERVIEW_PERIOD_LABELS: Record<OverviewPeriod, string> = {
  today: "Today",
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
};
const PERIOD_DAYS: Record<OverviewPeriod, number> = { today: 1, "7d": 7, "30d": 30, "90d": 90 };

/** 3onShift reports platform-wide days in Sydney time. */
export const PLATFORM_TIMEZONE = "Australia/Sydney";
const DAY_MS = 24 * 60 * 60 * 1000;

export function parseOverviewPeriod(value: unknown): OverviewPeriod {
  return OVERVIEW_PERIODS.includes(value as OverviewPeriod) ? (value as OverviewPeriod) : "7d";
}

/** Milliseconds the zone's wall clock is ahead of UTC at an instant. */
function zoneOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const wall = Date.UTC(
    read("year"),
    read("month") - 1,
    read("day"),
    read("hour"),
    read("minute"),
    read("second"),
  );
  return wall - Math.floor(at.getTime() / 1000) * 1000;
}

/** The calendar date (YYYY-MM-DD) an instant falls on in the given time zone. */
export function zonedDateKey(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** A calendar date moved by whole days; plain date arithmetic, no clock involved. */
export function addCalendarDays(date: string, days: number): string {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * The instant a calendar date begins in the given time zone. The offset is looked up at the
 * midnight itself, so 23-hour and 25-hour daylight-saving days get their real bounds.
 */
export function zonedMidnight(date: string, timeZone: string): Date {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  const wall = Date.UTC(year, month - 1, day);
  const first = wall - zoneOffsetMs(new Date(wall), timeZone);
  return new Date(wall - zoneOffsetMs(new Date(first), timeZone));
}

/** The instant the current day began in the given time zone. */
export function zonedDayStart(now: Date, timeZone: string): Date {
  return zonedMidnight(zonedDateKey(now, timeZone), timeZone);
}

/**
 * A period runs from the local midnight that began its first day to now and always includes
 * today; the comparison period is the same length of time immediately before it.
 */
export function overviewRange(period: OverviewPeriod, now: Date, timeZone = PLATFORM_TIMEZONE) {
  const today = zonedDateKey(now, timeZone);
  const from = zonedMidnight(addCalendarDays(today, -(PERIOD_DAYS[period] - 1)), timeZone);
  const previousFrom = new Date(from.getTime() - (now.getTime() - from.getTime()));
  return { from, to: now, previousFrom, previousTo: from };
}

/** Whole-percent change against the previous period; null when there is nothing to compare with. */
export function changePercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export type FunnelFacts = {
  hasDetails: boolean;
  menuItems: number;
  hasNumber: boolean;
  hadPhoneCall: boolean;
  isLive: boolean;
};

/** How many restaurants have reached each setup step. */
export function setupFunnel(restaurants: FunnelFacts[]) {
  const count = (test: (row: FunnelFacts) => boolean) => restaurants.filter(test).length;
  return [
    { label: "Signed up", count: restaurants.length },
    { label: "Details done", count: count((row) => row.hasDetails) },
    { label: "Menu added", count: count((row) => row.menuItems > 0) },
    { label: "AI number active", count: count((row) => row.hasNumber) },
    { label: "First real call", count: count((row) => row.hadPhoneCall) },
    { label: "Live", count: count((row) => row.isLive) },
  ];
}

/** A restaurant has gone silent when it took real calls before but none in the last 7 days. */
export function hasGoneSilent(lastCallAt: string | null, now: Date): boolean {
  return Boolean(lastCallAt) && now.getTime() - new Date(lastCallAt!).getTime() > 7 * DAY_MS;
}

export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  if (total < 60) return `${total}s`;
  return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, "0")}s`;
}

/**
 * The UTC instants that bound a from/to pair of calendar dates (YYYY-MM-DD), both inclusive:
 * local midnight of the first day to local midnight of the day after the last.
 */
export function dateRangeBounds(
  from: string | undefined,
  to: string | undefined,
  timeZone = PLATFORM_TIMEZONE,
): { from: string | null; to: string | null } {
  return {
    from: from ? zonedMidnight(from, timeZone).toISOString() : null,
    to: to ? zonedMidnight(addCalendarDays(to, 1), timeZone).toISOString() : null,
  };
}

/**
 * AI minutes are unusual when they at least doubled against the period before
 * and grew by 10 minutes or more, so tiny restaurants do not raise false alarms.
 */
export function isUsageSpike(currentMinutes: number, previousMinutes: number): boolean {
  return currentMinutes - previousMinutes >= 10 && currentMinutes >= previousMinutes * 2;
}
