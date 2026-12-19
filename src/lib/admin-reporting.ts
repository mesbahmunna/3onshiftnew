// Pure rules for the admin dashboard reports: what counts as a test, an answered call,
// a linked order, verified service evidence and a usage warning. No data access here.
import {
  type FunnelFacts,
  type OverviewPeriod,
  PLATFORM_TIMEZONE,
  addCalendarDays,
  hasGoneSilent,
  isUsageSpike,
  overviewRange,
  setupFunnel,
  zonedDateKey,
  zonedMidnight,
} from "@/lib/admin-overview";

// ----- Filters -----

export const REPORT_MODES = ["live", "test", "all"] as const;
export type ReportMode = (typeof REPORT_MODES)[number];
export const REPORT_MODE_LABELS: Record<ReportMode, string> = {
  live: "Live",
  test: "Test",
  all: "All",
};
export function parseReportMode(value: unknown): ReportMode {
  return REPORT_MODES.find((mode) => mode === value) ?? "live";
}

export const REPORT_TIMEZONES = [
  "Australia/Sydney",
  "Australia/Brisbane",
  "Australia/Adelaide",
  "Australia/Darwin",
  "Australia/Perth",
  "Pacific/Auckland",
  "UTC",
] as const;
export type ReportTimezone = (typeof REPORT_TIMEZONES)[number];
export function parseReportTimezone(value: unknown): ReportTimezone {
  return REPORT_TIMEZONES.find((zone) => zone === value) ?? PLATFORM_TIMEZONE;
}

export const REPORT_TABS = ["operations", "business", "health"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];
export function parseReportTab(value: unknown): ReportTab {
  return REPORT_TABS.find((tab) => tab === value) ?? "operations";
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function parseReportDate(value: unknown): string | undefined {
  return typeof value === "string" && DATE.test(value) && !Number.isNaN(Date.parse(value))
    ? value
    : undefined;
}

const DAY_MS = 86_400_000;

/** The dashboard's choices as kept in the page address. */
export type DashboardSearch = {
  tab?: ReportTab;
  range?: OverviewPeriod;
  from?: string;
  to?: string;
  tz?: ReportTimezone;
  mode?: ReportMode;
  restaurant?: string;
};
export type DashboardSearchPatch = { [K in keyof DashboardSearch]?: DashboardSearch[K] | undefined };

/** Keeps only the choices that differ from the defaults, so links stay short. */
export function cleanDashboardSearch(input: DashboardSearchPatch): DashboardSearch {
  const result: DashboardSearch = {};
  if (input.tab && input.tab !== "operations") result.tab = input.tab;
  if (input.range && input.range !== "7d") result.range = input.range;
  if (input.from && input.to) {
    result.from = input.from;
    result.to = input.to;
  }
  if (input.tz && input.tz !== PLATFORM_TIMEZONE) result.tz = input.tz;
  if (input.mode && input.mode !== "live") result.mode = input.mode;
  if (input.restaurant) result.restaurant = input.restaurant;
  return result;
}

/**
 * The report window. A valid custom from/to pair (calendar dates in the chosen time zone,
 * both inclusive, never past now) wins over the preset. Bounds are real local midnights, so
 * a daylight-saving day is 23 or 25 hours long. A finished custom window is compared with the
 * same number of calendar days before it; a window still running, with the same elapsed time.
 */
export function resolveReportRange(
  input: { period: OverviewPeriod; from?: string | undefined; to?: string | undefined; timeZone: string },
  now: Date,
) {
  const today = zonedDateKey(now, input.timeZone);
  if (input.from && input.to && input.from <= input.to && input.from <= today) {
    const from = zonedMidnight(input.from, input.timeZone);
    const end = zonedMidnight(addCalendarDays(input.to, 1), input.timeZone);
    const finished = end.getTime() <= now.getTime();
    const to = finished ? end : now;
    const calendarDays =
      Math.round((Date.parse(input.to) - Date.parse(input.from)) / DAY_MS) + 1;
    const previousFrom = finished
      ? zonedMidnight(addCalendarDays(input.from, -calendarDays), input.timeZone)
      : new Date(from.getTime() - (to.getTime() - from.getTime()));
    return {
      from,
      to,
      previousFrom,
      previousTo: from,
      custom: true,
      fromDate: input.from,
      toDate: finished ? input.to : today,
    };
  }
  const range = overviewRange(input.period, now, input.timeZone);
  return { ...range, custom: false, fromDate: zonedDateKey(range.from, input.timeZone), toDate: today };
}

/** Whole days covered by a window, at least one. */
export function rangeDays(from: Date, to: Date): number {
  return Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY_MS));
}

export function inRange(value: string | null, from: Date, to: Date): boolean {
  if (!value) return false;
  const time = new Date(value).getTime();
  return time >= from.getTime() && time < to.getTime();
}

/** Live keeps real records, Test keeps test records, All keeps both. */
export function matchesMode(isTest: boolean, mode: ReportMode): boolean {
  return mode === "all" || (mode === "test") === isTest;
}

export function rate(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

// ----- Calls -----

export type CallRow = {
  id: string;
  restaurant_id: string;
  direction: string;
  access_source: string;
  purpose: string | null;
  outcome: string;
  started_at: string;
  ended_at: string | null;
  error_message: string | null;
  usage_seconds: number | null;
};

export const isTestCall = (call: Pick<CallRow, "direction">) => call.direction === "test";

export const CHANNELS = ["phone", "web_talk", "chat", "other"] as const;
export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_LABELS: Record<Channel, string> = {
  phone: "Phone",
  web_talk: "Website talk",
  chat: "Website chat",
  other: "Practice or other",
};

/** Where the conversation happened, from the fields the call itself stores. */
export function callChannel(call: Pick<CallRow, "access_source" | "purpose">): Channel {
  if (call.access_source === "phone") return "phone";
  if (call.purpose === "website_chat") return "chat";
  if (call.purpose === "website_widget") return "web_talk";
  return "other";
}

export type CallResult =
  | "answered"
  | "transferred"
  | "missed"
  | "failed"
  | "in_progress"
  | "unresolved"
  | "other";

/** A call still "in progress" after this long never had its end recorded. */
export const STALE_CALL_MS = 2 * 60 * 60 * 1000;

/**
 * What became of one inbound attempt. Only a stored "completed" outcome counts as answered;
 * an open call is never assumed to have succeeded.
 */
export function callResult(call: Pick<CallRow, "outcome" | "started_at">, now: Date): CallResult {
  switch (call.outcome) {
    case "completed":
      return "answered";
    case "transferred":
      return "transferred";
    case "missed":
      return "missed";
    case "failed":
      return "failed";
    case "in_progress":
      return now.getTime() - new Date(call.started_at).getTime() > STALE_CALL_MS
        ? "unresolved"
        : "in_progress";
    default:
      return "other";
  }
}

export type CallCounts = {
  attempts: number;
  answered: number;
  transferred: number;
  missed: number;
  failed: number;
  inProgress: number;
  unresolved: number;
  other: number;
  /** Calls with an error recorded, whatever their outcome (a failed session can still be transferred). */
  withError: number;
};

const emptyCounts = (): CallCounts => ({
  attempts: 0,
  answered: 0,
  transferred: 0,
  missed: 0,
  failed: 0,
  inProgress: 0,
  unresolved: 0,
  other: 0,
  withError: 0,
});

function addCall(counts: CallCounts, call: CallRow, now: Date) {
  counts.attempts += 1;
  const result = callResult(call, now);
  if (result === "in_progress") counts.inProgress += 1;
  else counts[result] += 1;
  if (call.error_message || call.outcome === "failed") counts.withError += 1;
}

export function summariseCalls(calls: readonly CallRow[], now: Date) {
  const total = emptyCounts();
  const byChannel: Record<Channel, CallCounts> = {
    phone: emptyCounts(),
    web_talk: emptyCounts(),
    chat: emptyCounts(),
    other: emptyCounts(),
  };
  let usageSeconds = 0;
  let usageMissing = 0;
  let durationSum = 0;
  let durationCount = 0;
  for (const call of calls) {
    addCall(total, call, now);
    addCall(byChannel[callChannel(call)], call, now);
    if (call.usage_seconds === null) {
      // Chat has no talk time; only a finished voice call should carry AI seconds.
      if (call.ended_at && callChannel(call) !== "chat") usageMissing += 1;
    } else usageSeconds += Number(call.usage_seconds);
    if (call.outcome === "completed" && call.ended_at) {
      durationSum += (new Date(call.ended_at).getTime() - new Date(call.started_at).getTime()) / 1000;
      durationCount += 1;
    }
  }
  // Calls still open have no result yet, so they are left out of both rates.
  const finished = total.attempts - total.inProgress;
  return {
    ...total,
    byChannel,
    usageSeconds: Math.round(usageSeconds),
    usageMissing,
    avgAnsweredSeconds: durationCount ? Math.round(durationSum / durationCount) : null,
    successRate: rate(total.answered, finished),
    errorRate: rate(total.withError, finished),
  };
}
export type CallSummary = ReturnType<typeof summariseCalls>;

// ----- Orders and reservations -----

export type OrderRow = {
  id: string;
  restaurant_id: string;
  call_id: string | null;
  source: string;
  status: string;
  order_type: string;
  total_cents: number;
  payment_status: string;
  paid_at: string | null;
  created_at: string;
};
export type ReservationRow = {
  id: string;
  restaurant_id: string;
  call_id: string | null;
  source: string;
  status: string;
  created_at: string;
};

export const isTestRecord = (row: { source: string }) => row.source === "test";

export const RECORD_ORIGINS = ["phone", "web_talk", "chat", "staff", "unlinked"] as const;
export type RecordOrigin = (typeof RECORD_ORIGINS)[number];
export const ORIGIN_LABELS: Record<RecordOrigin, string> = {
  phone: "Phone",
  web_talk: "Website talk",
  chat: "Website chat",
  staff: "Added by staff",
  unlinked: "No linked conversation",
};

/**
 * Where an order or reservation came from. A linked conversation decides it; without one
 * only a staff entry is known, and everything else stays "unlinked" rather than guessed.
 */
export function recordOrigin(
  row: { call_id: string | null; source: string },
  calls: ReadonlyMap<string, Pick<CallRow, "access_source" | "purpose">>,
): RecordOrigin {
  const call = row.call_id ? calls.get(row.call_id) : undefined;
  if (call) {
    const channel = callChannel(call);
    if (channel !== "other") return channel;
  }
  return row.source === "manual" ? "staff" : "unlinked";
}

const originCounts = (): Record<RecordOrigin, number> => ({
  phone: 0,
  web_talk: 0,
  chat: 0,
  staff: 0,
  unlinked: 0,
});

export function summariseOrders(
  orders: readonly OrderRow[],
  calls: ReadonlyMap<string, Pick<CallRow, "access_source" | "purpose">>,
) {
  const byOrigin = originCounts();
  let cancelled = 0;
  let pickup = 0;
  let delivery = 0;
  let waiting = 0;
  for (const order of orders) {
    byOrigin[recordOrigin(order, calls)] += 1;
    if (order.status === "cancelled") cancelled += 1;
    if (order.order_type === "pickup") pickup += 1;
    else delivery += 1;
    if (order.status === "new") waiting += 1;
  }
  return { total: orders.length, byOrigin, cancelled, pickup, delivery, waiting };
}

export function summariseReservations(
  reservations: readonly ReservationRow[],
  calls: ReadonlyMap<string, Pick<CallRow, "access_source" | "purpose">>,
) {
  const byOrigin = originCounts();
  let cancelled = 0;
  let pending = 0;
  for (const row of reservations) {
    byOrigin[recordOrigin(row, calls)] += 1;
    if (row.status === "cancelled" || row.status === "rejected") cancelled += 1;
    if (row.status === "pending") pending += 1;
  }
  return { total: reservations.length, byOrigin, cancelled, pending };
}

/**
 * Per channel: of the conversations that have finished, how many have an order or a
 * reservation linked to them. Unlinked orders are never credited to a channel.
 */
export function conversionByChannel(
  calls: readonly CallRow[],
  orders: readonly Pick<OrderRow, "call_id">[],
  reservations: readonly Pick<ReservationRow, "call_id">[],
  now: Date,
) {
  const withOrder = new Set(orders.flatMap((row) => (row.call_id ? [row.call_id] : [])));
  const withReservation = new Set(reservations.flatMap((row) => (row.call_id ? [row.call_id] : [])));
  return CHANNELS.map((channel) => {
    const finished = calls.filter(
      (call) => callChannel(call) === channel && callResult(call, now) !== "in_progress",
    );
    const toOrder = finished.filter((call) => withOrder.has(call.id)).length;
    const toReservation = finished.filter((call) => withReservation.has(call.id)).length;
    const converted = finished.filter(
      (call) => withOrder.has(call.id) || withReservation.has(call.id),
    ).length;
    return {
      channel,
      conversations: finished.length,
      toOrder,
      toReservation,
      converted,
      rate: rate(converted, finished.length),
    };
  }).filter((row) => row.conversations > 0);
}

// ----- Charts -----

function dayKey(value: Date | string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(value),
  );
}

/** One row per calendar day of the window in the chosen time zone, empty days included. */
export function dailySeries(
  input: { calls: readonly { started_at: string }[]; orders: readonly { created_at: string }[]; reservations: readonly { created_at: string }[] },
  from: Date,
  to: Date,
  timeZone: string,
) {
  const days = new Map<string, { day: string; calls: number; orders: number; reservations: number }>();
  // Six-hour steps cross every calendar day once, daylight-saving days included.
  for (let time = from.getTime(); time < to.getTime(); time += DAY_MS / 4) {
    const day = dayKey(new Date(time), timeZone);
    if (!days.has(day)) days.set(day, { day, calls: 0, orders: 0, reservations: 0 });
  }
  const bump = (value: string, field: "calls" | "orders" | "reservations") => {
    const row = days.get(dayKey(value, timeZone));
    if (row) row[field] += 1;
  };
  for (const call of input.calls) bump(call.started_at, "calls");
  for (const order of input.orders) bump(order.created_at, "orders");
  for (const row of input.reservations) bump(row.created_at, "reservations");
  return [...days.values()];
}

export function hourlySeries(calls: readonly { started_at: string }[], timeZone: string) {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, calls: 0 }));
  const format = new Intl.DateTimeFormat("en-GB", { timeZone, hourCycle: "h23", hour: "2-digit" });
  for (const call of calls) {
    const row = hours[Number(format.format(new Date(call.started_at)))];
    if (row) row.calls += 1;
  }
  return hours;
}

// ----- Alerts -----

export const ALERT_SEVERITIES = ["critical", "high", "medium", "low"] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];
export const SEVERITY_LABELS: Record<AlertSeverity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};
export type AlertLink = "phone" | "activity_calls" | "activity_orders" | "activity_callbacks" | "finance" | "restaurant";
export type DashboardAlert = {
  key: string;
  severity: AlertSeverity;
  text: string;
  /** What the alert is based on, so nobody has to take it on trust. */
  evidence: string;
  link: AlertLink;
  restaurantId: string | null;
  isTest: boolean;
};

/** Most severe first; equal severities keep the order they were raised in. */
export function rankAlerts<T extends { severity: AlertSeverity }>(alerts: readonly T[]): T[] {
  return alerts
    .map((alert, index) => ({ alert, index }))
    .sort(
      (a, b) =>
        ALERT_SEVERITIES.indexOf(a.alert.severity) - ALERT_SEVERITIES.indexOf(b.alert.severity) ||
        a.index - b.index,
    )
    .map((item) => item.alert);
}

/** How long the kitchen has to accept a paid order before it is flagged. */
export const KITCHEN_GRACE_MINUTES = 10;

/**
 * Paid orders the kitchen has not acknowledged. The evidence is strict: the payment provider
 * confirmed payment (payment_status "paid" with a paid time) and the order is still "new",
 * the status it holds until someone accepts it. Test orders are never flagged.
 */
export function unacknowledgedPaidOrders<
  T extends Pick<OrderRow, "payment_status" | "paid_at" | "status" | "source">,
>(orders: readonly T[], now: Date, graceMinutes = KITCHEN_GRACE_MINUTES): T[] {
  return orders.filter(
    (order) =>
      !isTestRecord(order) &&
      order.payment_status === "paid" &&
      order.status === "new" &&
      order.paid_at !== null &&
      now.getTime() - new Date(order.paid_at).getTime() > graceMinutes * 60_000,
  );
}

// ----- Service health -----

export type ServiceStatus =
  | "not_configured"
  | "configured_unverified"
  | "last_attempt_failed"
  | "verified_recent"
  | "verified_stale"
  | "unknown";
export const SERVICE_STATUS_LABELS: Record<ServiceStatus, string> = {
  not_configured: "Not configured",
  configured_unverified: "Configured, not verified",
  last_attempt_failed: "Last attempt failed",
  verified_recent: "Verified by recent activity",
  verified_stale: "Worked before, no recent activity",
  unknown: "Unknown",
};

/** Activity older than this no longer proves a service works today. */
export const EVIDENCE_FRESH_DAYS = 7;

/**
 * A service is "verified" only by a recorded success. Having keys in place is reported as
 * configured, and nothing more; `configured: null` means there are no keys to check.
 */
export function serviceStatus(
  input: { configured: boolean | null; lastSuccessAt: string | null; lastFailureAt: string | null },
  now: Date,
): ServiceStatus {
  if (input.configured === false) return "not_configured";
  const success = input.lastSuccessAt ? new Date(input.lastSuccessAt).getTime() : null;
  const failure = input.lastFailureAt ? new Date(input.lastFailureAt).getTime() : null;
  if (failure !== null && (success === null || failure > success)) return "last_attempt_failed";
  if (success === null) return input.configured === null ? "unknown" : "configured_unverified";
  return now.getTime() - success <= EVIDENCE_FRESH_DAYS * DAY_MS ? "verified_recent" : "verified_stale";
}

// ----- Business: order money, subscriptions, costs -----

export type MoneyCount = { count: number; cents: number };
const moneyCount = (): MoneyCount => ({ count: 0, cents: 0 });
const add = (target: MoneyCount, cents: number) => {
  target.count += 1;
  target.cents += cents;
};

/**
 * Money that belongs to restaurants, never 3onShift revenue. Every order lands in exactly
 * one of cancelled / refunded / paid / pending, so the four add up to the total placed.
 */
export function orderMoneySummary(orders: readonly OrderRow[]) {
  const summary = {
    placed: moneyCount(),
    paidOnline: moneyCount(),
    pending: moneyCount(),
    cancelled: moneyCount(),
    refunded: moneyCount(),
    pickup: moneyCount(),
    delivery: moneyCount(),
  };
  for (const order of orders) {
    add(summary.placed, order.total_cents);
    if (order.payment_status === "refunded") add(summary.refunded, order.total_cents);
    else if (order.status === "cancelled") add(summary.cancelled, order.total_cents);
    else if (order.payment_status === "paid") add(summary.paidOnline, order.total_cents);
    else add(summary.pending, order.total_cents);
    if (order.status !== "cancelled" && order.payment_status !== "refunded") {
      add(order.order_type === "pickup" ? summary.pickup : summary.delivery, order.total_cents);
    }
  }
  return summary;
}

export type SubscriptionRow = {
  environment: string;
  plan_key: string;
  status: string;
  created_at: string;
  canceled_at: string | null;
};

/**
 * Counts from the stored subscription records of one environment. "Paying" is only what the
 * record says (status "active"); trials, paused and overdue records are counted apart.
 * MRR is list price excluding GST for active records, so discounts are not reflected.
 */
export function summariseSubscriptions(
  rows: readonly SubscriptionRow[],
  listPriceIncGstCents: Readonly<Record<string, number>>,
  from: Date,
  to: Date,
  gstRatePercent = 10,
) {
  const count = (status: string) => rows.filter((row) => row.status === status).length;
  const active = rows.filter((row) => row.status === "active");
  const priced = active.filter((row) => listPriceIncGstCents[row.plan_key] !== undefined);
  const activeAtStart = rows.filter(
    (row) =>
      new Date(row.created_at).getTime() < from.getTime() &&
      (row.canceled_at === null || new Date(row.canceled_at).getTime() >= from.getTime()),
  ).length;
  const churned = rows.filter((row) => inRange(row.canceled_at, from, to)).length;
  return {
    records: rows.length,
    activePaying: active.length,
    trialing: count("trialing"),
    paused: count("paused"),
    pastDue: count("past_due"),
    incomplete: count("incomplete"),
    cancelled: count("canceled"),
    newInPeriod: rows.filter((row) => inRange(row.created_at, from, to)).length,
    churnedInPeriod: churned,
    activeAtStart,
    churnRate: rate(churned, activeAtStart),
    mrrListExGstCents: priced.reduce(
      (sum, row) => sum + exGstCents(listPriceIncGstCents[row.plan_key] ?? 0, gstRatePercent),
      0,
    ),
    activeWithoutPrice: active.length - priced.length,
  };
}

export function exGstCents(incGstCents: number, gstRatePercent = 10): number {
  return Math.round((incGstCents * 100) / (100 + gstRatePercent));
}

/** Rates the admin types in. Nothing is assumed: an empty rate leaves that cost out and says so. */
export type CostModel = {
  perMinuteCents: number | null;
  perSmsCents: number | null;
  numberMonthlyCents: number | null;
};
export const EMPTY_COST_MODEL: CostModel = { perMinuteCents: null, perSmsCents: null, numberMonthlyCents: null };
export const hasCostModel = (model: CostModel) =>
  model.perMinuteCents !== null || model.perSmsCents !== null || model.numberMonthlyCents !== null;

export const USAGE_THRESHOLDS = [0.5, 0.75, 1] as const;
export type UsageLevel = "unknown" | "ok" | "watch" | "warning" | "over";
export const USAGE_LEVEL_LABELS: Record<UsageLevel, string> = {
  unknown: "Not known",
  ok: "Under 50%",
  watch: "50% or more",
  warning: "75% or more",
  over: "100% or more",
};

/** Cost as a share of the package's list price: 50%, 75% and 100% are the warning steps. */
export function usageLevel(share: number | null): UsageLevel {
  if (share === null) return "unknown";
  if (share >= 1) return "over";
  if (share >= 0.75) return "warning";
  if (share >= 0.5) return "watch";
  return "ok";
}

/** The part of an average month (365/12 days) that a window covers. */
export function monthShare(days: number): number {
  return days / (365 / 12);
}

export type ProfitInput = {
  aiSeconds: number;
  textsSent: number;
  hasNumber: boolean;
  /** Monthly list price including GST, or null when no package is assigned. */
  listPriceIncGstCents: number | null;
};

/**
 * Modelled figures for one restaurant over a window. The "price" side is the package list
 * price excluding GST, pro-rated to the window; it is not confirmed revenue. Costs include
 * only the rates supplied; a restaurant without a package has no share or margin.
 */
export function modelProfit(input: ProfitInput, model: CostModel, days: number, gstRatePercent = 10) {
  const share = monthShare(days);
  const listExGstCents =
    input.listPriceIncGstCents === null
      ? null
      : Math.round(exGstCents(input.listPriceIncGstCents, gstRatePercent) * share);
  if (!hasCostModel(model)) {
    return { listExGstCents, costCents: null, marginCents: null, costShare: null, level: usageLevel(null) };
  }
  const costCents = Math.round(
    (model.perMinuteCents ?? 0) * (input.aiSeconds / 60) +
      (model.perSmsCents ?? 0) * input.textsSent +
      (input.hasNumber ? (model.numberMonthlyCents ?? 0) * share : 0),
  );
  const costShare = listExGstCents ? costCents / listExGstCents : null;
  return {
    listExGstCents,
    costCents,
    marginCents: listExGstCents === null ? null : listExGstCents - costCents,
    costShare,
    level: usageLevel(costShare),
  };
}


// ----- Operations report -----

export const PLATFORM_REPORT_NOTE = "Current state, not limited to the chosen dates.";

export type RestaurantFacts = {
  id: string;
  name: string;
  suburb: string;
  phone_number: string | null;
  is_live: boolean;
  ai_paused: boolean;
  onboarding_step: number;
  package: string | null;
  created_at: string;
  hasDetails: boolean;
  menuItems: number;
  hoursDays: number;
  /** Last real (non-test) call and order ever recorded, and the first real phone call. */
  lastCallAt: string | null;
  lastOrderAt: string | null;
  firstPhoneCallAt: string | null;
};

type Window = { from: Date; to: Date; previousFrom: Date; previousTo: Date };
type LinkedCalls = ReadonlyMap<string, Pick<CallRow, "access_source" | "purpose">>;

const latest = (...values: (string | null)[]) =>
  values.reduce<string | null>((best, value) => (value && (!best || value > best) ? value : best), null);

/**
 * Everything the Operations tab shows for one window. The rows passed in are already limited
 * to the chosen Live/Test/All mode and restaurant, and cover the comparison window too.
 */
export function buildOperations(input: {
  calls: readonly CallRow[];
  orders: readonly OrderRow[];
  reservations: readonly ReservationRow[];
  linkedCalls: LinkedCalls;
  restaurants: readonly RestaurantFacts[];
  range: Window;
  timeZone: string;
  now: Date;
}) {
  const { from, to, previousFrom, previousTo } = input.range;
  const calls = input.calls.filter((row) => inRange(row.started_at, from, to));
  const orders = input.orders.filter((row) => inRange(row.created_at, from, to));
  const reservations = input.reservations.filter((row) => inRange(row.created_at, from, to));
  const beforeCalls = input.calls.filter((row) => inRange(row.started_at, previousFrom, previousTo));
  const callSummary = summariseCalls(calls, input.now);
  const before = summariseCalls(beforeCalls, input.now);

  const perRestaurant = input.restaurants.map((restaurant) => {
    const own = <T extends { restaurant_id: string }>(rows: readonly T[]) =>
      rows.filter((row) => row.restaurant_id === restaurant.id);
    const summary = summariseCalls(own(calls), input.now);
    const aiMinutes = Math.round(summary.usageSeconds / 60);
    const previousAiMinutes = Math.round(summariseCalls(own(beforeCalls), input.now).usageSeconds / 60);
    return {
      id: restaurant.id,
      name: restaurant.name,
      suburb: restaurant.suburb,
      hasNumber: Boolean(restaurant.phone_number),
      isLive: restaurant.is_live,
      aiPaused: restaurant.ai_paused,
      attempts: summary.attempts,
      answered: summary.answered,
      notAnswered: summary.missed + summary.failed,
      withError: summary.withError,
      orders: own(orders).length,
      reservations: own(reservations).length,
      aiMinutes,
      previousAiMinutes,
      usageSpike: isUsageSpike(aiMinutes, previousAiMinutes),
      lastActivityAt: latest(restaurant.lastCallAt, restaurant.lastOrderAt),
    };
  });

  return {
    calls: callSummary,
    previous: {
      attempts: before.attempts,
      answered: before.answered,
      withError: before.withError,
      usageSeconds: before.usageSeconds,
      avgAnsweredSeconds: before.avgAnsweredSeconds,
      orders: input.orders.filter((row) => inRange(row.created_at, previousFrom, previousTo)).length,
      reservations: input.reservations.filter((row) => inRange(row.created_at, previousFrom, previousTo))
        .length,
    },
    conversion: conversionByChannel(calls, orders, reservations, input.now),
    orders: summariseOrders(orders, input.linkedCalls),
    reservations: summariseReservations(reservations, input.linkedCalls),
    days: dailySeries({ calls, orders, reservations }, from, to, input.timeZone),
    hours: hourlySeries(calls, input.timeZone),
    restaurants: perRestaurant,
    silent: input.restaurants.flatMap((row) =>
      hasGoneSilent(row.lastCallAt, input.now)
        ? [{ id: row.id, name: row.name, lastCallAt: row.lastCallAt }]
        : [],
    ),
    funnel: setupFunnel(
      input.restaurants.map(
        (row): FunnelFacts => ({
          hasDetails: row.hasDetails,
          menuItems: row.menuItems,
          hasNumber: Boolean(row.phone_number),
          hadPhoneCall: Boolean(row.firstPhoneCallAt),
          isLive: row.is_live,
        }),
      ),
    ),
    platform: {
      restaurants: input.restaurants.length,
      live: input.restaurants.filter((row) => row.is_live && !row.ai_paused).length,
      paused: input.restaurants.filter((row) => row.ai_paused).length,
      withNumber: input.restaurants.filter((row) => row.phone_number).length,
    },
  };
}
export type OperationsSummary = ReturnType<typeof buildOperations>;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Live alerts from the current state of real (non-test) records, most severe first. They do
 * not follow the report filters. Each one says what it is based on.
 */
export function buildAlerts(
  input: {
    restaurants: readonly RestaurantFacts[];
    wrongAddress: readonly { phoneNumber: string; restaurantId: string }[];
    failedRequests: readonly { restaurant_id: string; requested_number: string }[];
    paidOrders: readonly (Pick<OrderRow, "id" | "restaurant_id" | "payment_status" | "paid_at" | "status" | "source">)[];
    waitingCallbacks: readonly { restaurant_id: string }[];
    errorCalls24h: number;
    staleCalls: number;
    payoutsNeedingDetails: readonly { id: string; restaurant_id: string; test: boolean }[];
  },
  now: Date,
): DashboardAlert[] {
  const name = new Map(input.restaurants.map((row) => [row.id, row.name]));
  const of = (id: string) => name.get(id) ?? "Restaurant";
  const alerts: DashboardAlert[] = [];
  const push = (alert: Omit<DashboardAlert, "isTest"> & { isTest?: boolean }) =>
    alerts.push({ isTest: false, ...alert });

  for (const item of input.wrongAddress) {
    push({
      key: `address-${item.phoneNumber}`,
      severity: "critical",
      text: `${of(item.restaurantId)}: calls to ${item.phoneNumber} are not reaching 3onShift`,
      evidence: "The phone provider lists a different call address for this number.",
      link: "phone",
      restaurantId: item.restaurantId,
    });
  }
  const waitingByRestaurant = new Map<string, number>();
  for (const order of unacknowledgedPaidOrders(input.paidOrders, now)) {
    waitingByRestaurant.set(order.restaurant_id, (waitingByRestaurant.get(order.restaurant_id) ?? 0) + 1);
  }
  for (const [restaurantId, count] of waitingByRestaurant) {
    push({
      key: `paid-waiting-${restaurantId}`,
      severity: "critical",
      text: `${of(restaurantId)}: ${plural(count, "paid order")} still not accepted after ${KITCHEN_GRACE_MINUTES} minutes`,
      evidence:
        "Payment is confirmed and the order status is still New. This shows nobody has accepted it; it is not proof that printing failed.",
      link: "activity_orders",
      restaurantId,
    });
  }
  for (const request of input.failedRequests) {
    push({
      key: `request-${request.restaurant_id}`,
      severity: "high",
      text: `${of(request.restaurant_id)}: number request for ${request.requested_number} failed`,
      evidence: "The saved number request has the status Failed.",
      link: "phone",
      restaurantId: request.restaurant_id,
    });
  }
  const callbacks = new Map<string, number>();
  for (const row of input.waitingCallbacks) {
    callbacks.set(row.restaurant_id, (callbacks.get(row.restaurant_id) ?? 0) + 1);
  }
  for (const [restaurantId, count] of callbacks) {
    push({
      key: `callback-${restaurantId}`,
      severity: "high",
      text: `${of(restaurantId)}: ${plural(count, "callback request")} waiting over an hour`,
      evidence: "Callback requests still marked New that were created more than an hour ago.",
      link: "activity_callbacks",
      restaurantId,
    });
  }
  for (const row of input.restaurants) {
    if (row.is_live && !row.phone_number) {
      push({
        key: `nophone-${row.id}`,
        severity: "high",
        text: `${row.name} is marked live without an AI number`,
        evidence: "The restaurant is switched to live and has no assigned number.",
        link: "restaurant",
        restaurantId: row.id,
      });
    }
    if (row.phone_number && (row.menuItems === 0 || row.hoursDays === 0)) {
      const missing = [row.menuItems === 0 ? "menu" : "", row.hoursDays === 0 ? "opening hours" : ""]
        .filter(Boolean)
        .join(" or ");
      push({
        key: `incomplete-${row.id}`,
        severity: "high",
        text: `${row.name} has an AI number but no ${missing}`,
        evidence: "Counted from the saved menu items and opening hours.",
        link: "restaurant",
        restaurantId: row.id,
      });
    }
  }
  if (input.errorCalls24h > 0) {
    push({
      key: "call-errors",
      severity: "medium",
      text: `${plural(input.errorCalls24h, "real call")} ended in error in the last 24 hours`,
      evidence: "Calls saved with the outcome Failed or with an error message. Test calls are left out.",
      link: "activity_calls",
      restaurantId: null,
    });
  }
  for (const account of input.payoutsNeedingDetails) {
    push({
      key: `payout-${account.id}`,
      severity: "medium",
      text: `${of(account.restaurant_id)}: payout account needs more details${account.test ? " (test)" : ""}`,
      evidence: "The payout status last read from Stripe lists outstanding requirements.",
      link: "finance",
      restaurantId: account.restaurant_id,
      isTest: account.test,
    });
  }
  for (const row of input.restaurants) {
    if (hasGoneSilent(row.lastCallAt, now)) {
      push({
        key: `silent-${row.id}`,
        severity: "medium",
        text: `${row.name} has had no real calls for over 7 days`,
        evidence: "Its last real call is more than 7 days old.",
        link: "restaurant",
        restaurantId: row.id,
      });
    }
  }
  if (input.staleCalls > 0) {
    push({
      key: "stale-calls",
      severity: "low",
      text: `${plural(input.staleCalls, "real call")} never had an ending recorded`,
      evidence: "Calls still marked In progress more than 2 hours after they started.",
      link: "activity_calls",
      restaurantId: null,
    });
  }
  for (const row of input.restaurants) {
    if (row.onboarding_step < 4 && now.getTime() - new Date(row.created_at).getTime() > DAY_MS) {
      push({
        key: `setup-${row.id}`,
        severity: "low",
        text: `${row.name} has not finished guided setup (step ${row.onboarding_step} of 4)`,
        evidence: "The saved setup step is below 4, more than a day after the restaurant was created.",
        link: "restaurant",
        restaurantId: row.id,
      });
    }
  }
  return rankAlerts(alerts);
}

// ----- Service health -----

export type ServiceEvidence = {
  key: string;
  label: string;
  /** null = there is no key or setting to check for this service. */
  configured: boolean | null;
  configuredNote: string;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  /** What counts as success and failure for this service, and what is not recorded. */
  basis: string;
};

export function buildServiceHealth(services: readonly ServiceEvidence[], now: Date) {
  return services.map((service) => ({ ...service, status: serviceStatus(service, now) }));
}

// ----- Profitability -----

export type BusinessRestaurantRow = {
  id: string;
  name: string;
  package: string | null;
  hasNumber: boolean;
  listPriceIncGstCents: number | null;
  aiSeconds: number;
  previousAiSeconds: number;
  textsSent: number;
  orders: number;
  paidOnlineCents: number;
};

/** One line per restaurant with the modelled figures; `days` may be a fraction of a day. */
export function profitabilityRows(rows: readonly BusinessRestaurantRow[], model: CostModel, days: number) {
  return rows.map((row) => {
    const aiMinutes = Math.round(row.aiSeconds / 60);
    const previousAiMinutes = Math.round(row.previousAiSeconds / 60);
    return {
      ...row,
      aiMinutes,
      previousAiMinutes,
      usageSpike: isUsageSpike(aiMinutes, previousAiMinutes),
      ...modelProfit(
        {
          aiSeconds: row.aiSeconds,
          textsSent: row.textsSent,
          hasNumber: row.hasNumber,
          listPriceIncGstCents: row.listPriceIncGstCents,
        },
        model,
        days,
      ),
    };
  });
}
export type ProfitRow = ReturnType<typeof profitabilityRows>[number];

/** Sorts by any column; empty values always go last, whichever direction is chosen. */
export function sortRows<T, K extends keyof T>(rows: readonly T[], key: K, direction: "asc" | "desc"): T[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = a[key];
    const right = b[key];
    if (left === null || left === undefined) return right === null || right === undefined ? 0 : 1;
    if (right === null || right === undefined) return -1;
    if (typeof left === "string" && typeof right === "string") return sign * left.localeCompare(right);
    return sign * (Number(left) - Number(right));
  });
}

const dollars = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));

/** The profitability table as CSV cells. Empty means not known, never zero. */
export function profitabilityCsv(rows: readonly ProfitRow[], packageName: (id: string | null) => string) {
  return {
    headers: [
      "Restaurant",
      "Package",
      "Package list price for period excl GST (AUD, not confirmed revenue)",
      "AI minutes",
      "AI minutes previous period",
      "Usage spike",
      "Texts sent",
      "Has AI number",
      "Orders",
      "Order payments confirmed online (AUD, restaurant money)",
      "Modelled cost (AUD)",
      "Modelled margin (AUD)",
      "Cost as % of list price",
      "Warning level",
    ],
    rows: rows.map((row) => [
      row.name,
      packageName(row.package),
      dollars(row.listExGstCents),
      row.aiMinutes,
      row.previousAiMinutes,
      row.usageSpike ? "Yes" : "No",
      row.textsSent,
      row.hasNumber ? "Yes" : "No",
      row.orders,
      dollars(row.paidOnlineCents),
      dollars(row.costCents),
      dollars(row.marginCents),
      row.costShare === null ? "" : Math.round(row.costShare * 100),
      USAGE_LEVEL_LABELS[row.level],
    ]),
  };
}

export { isUsageSpike };
