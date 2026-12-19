import { describe, expect, it } from "vitest";
import { dateRangeBounds, overviewRange, zonedMidnight } from "./admin-overview";
import {
  type CallRow,
  type OrderRow,
  type ReservationRow,
  type RestaurantFacts,
  buildAlerts,
  buildOperations,
  buildServiceHealth,
  callResult,
  cleanDashboardSearch,
  matchesMode,
  modelProfit,
  orderMoneySummary,
  profitabilityCsv,
  profitabilityRows,
  resolveReportRange,
  sortRows,
  summariseCalls,
  summariseSubscriptions,
  unacknowledgedPaidOrders,
  usageLevel,
} from "./admin-reporting";

// All records below are made up for these tests.
const HOUR = 3_600_000;
const hours = (a: Date, b: Date) => (b.getTime() - a.getTime()) / HOUR;

describe("calendar day bounds", () => {
  it("gives Sydney's daylight-saving start day 23 hours", () => {
    const bounds = dateRangeBounds("2026-10-04", "2026-10-04", "Australia/Sydney");
    expect(bounds).toEqual({ from: "2026-10-03T14:00:00.000Z", to: "2026-10-04T13:00:00.000Z" });
    expect(hours(new Date(bounds.from!), new Date(bounds.to!))).toBe(23);
  });

  it("gives Sydney's daylight-saving end day 25 hours", () => {
    const bounds = dateRangeBounds("2026-04-05", "2026-04-05", "Australia/Sydney");
    expect(bounds).toEqual({ from: "2026-04-04T13:00:00.000Z", to: "2026-04-05T14:00:00.000Z" });
    expect(hours(new Date(bounds.from!), new Date(bounds.to!))).toBe(25);
  });

  it("starts 1 December in Auckland at 11:00 UTC on 30 November", () => {
    expect(zonedMidnight("2026-12-01", "Pacific/Auckland").toISOString()).toBe("2026-11-30T11:00:00.000Z");
    expect(dateRangeBounds("2026-12-01", "2026-12-01", "Pacific/Auckland").to).toBe("2026-12-01T11:00:00.000Z");
  });

  it("starts a preset on the real local midnight across a clock change", () => {
    // 6 October 2026, 9:00 am in Sydney; seven days back crosses the 4 October change.
    const now = new Date("2026-10-05T22:00:00Z");
    expect(overviewRange("7d", now).from.toISOString()).toBe("2026-09-29T14:00:00.000Z");
    expect(overviewRange("today", now).from.toISOString()).toBe("2026-10-05T13:00:00.000Z");
  });

  it("uses the Auckland calendar day for Today", () => {
    // 10:30 UTC on 30 November is still 30 November in Auckland; 11:30 UTC is 1 December.
    expect(overviewRange("today", new Date("2026-11-30T10:30:00Z"), "Pacific/Auckland").from.toISOString()).toBe(
      "2026-11-29T11:00:00.000Z",
    );
    expect(overviewRange("today", new Date("2026-11-30T11:30:00Z"), "Pacific/Auckland").from.toISOString()).toBe(
      "2026-11-30T11:00:00.000Z",
    );
  });
});

describe("resolveReportRange", () => {
  const now = new Date("2026-12-09T03:38:00Z");

  it("covers a finished custom range to the next local midnight and compares equal calendar days", () => {
    const range = resolveReportRange(
      { period: "7d", from: "2026-10-03", to: "2026-10-04", timeZone: "Australia/Sydney" },
      now,
    );
    expect(range.custom).toBe(true);
    expect(range.from.toISOString()).toBe("2026-10-02T14:00:00.000Z");
    expect(range.to.toISOString()).toBe("2026-10-04T13:00:00.000Z");
    expect(range.previousFrom.toISOString()).toBe("2026-09-30T14:00:00.000Z");
    expect(range.previousTo).toEqual(range.from);
  });

  it("stops a custom range that includes today at now", () => {
    const range = resolveReportRange(
      { period: "7d", from: "2026-12-08", to: "2026-12-20", timeZone: "Australia/Sydney" },
      now,
    );
    expect(range.to).toEqual(now);
    expect(range.toDate).toBe("2026-12-09");
  });

  it("falls back to the preset for a reversed or future range", () => {
    for (const custom of [
      { from: "2026-12-05", to: "2026-12-01" },
      { from: "2026-12-20", to: "2026-12-21" },
    ]) {
      const range = resolveReportRange({ period: "today", ...custom, timeZone: "Australia/Sydney" }, now);
      expect(range.custom).toBe(false);
      expect(range.from.toISOString()).toBe("2026-12-08T13:00:00.000Z");
    }
  });
});

const now = new Date("2026-12-09T03:38:00Z");
const range = {
  from: new Date("2026-12-08T13:00:00Z"),
  to: now,
  previousFrom: new Date("2026-12-07T13:00:00Z"),
  previousTo: new Date("2026-12-08T13:00:00Z"),
};
const call = (id: string, over: Partial<CallRow> = {}): CallRow => ({
  id,
  restaurant_id: "r1",
  direction: "inbound",
  access_source: "phone",
  purpose: null,
  outcome: "completed",
  started_at: "2026-12-08T22:00:00Z",
  ended_at: "2026-12-08T22:03:00Z",
  error_message: null,
  usage_seconds: 180,
  ...over,
});
const order = (id: string, over: Partial<OrderRow> = {}): OrderRow => ({
  id,
  restaurant_id: "r1",
  call_id: null,
  source: "ai",
  status: "accepted",
  order_type: "pickup",
  total_cents: 4000,
  payment_status: "unpaid",
  paid_at: null,
  created_at: "2026-12-08T22:05:00Z",
  ...over,
});
const facts = (id: string, over: Partial<RestaurantFacts> = {}): RestaurantFacts => ({
  id,
  name: `Sample ${id}`,
  suburb: "Testville",
  phone_number: "+61200000000",
  is_live: true,
  ai_paused: false,
  onboarding_step: 4,
  package: "starter",
  created_at: "2026-11-01T00:00:00Z",
  hasDetails: true,
  menuItems: 5,
  hoursDays: 7,
  lastCallAt: "2026-12-08T22:00:00Z",
  lastOrderAt: null,
  firstPhoneCallAt: "2026-11-02T00:00:00Z",
  ...over,
});

describe("call outcomes", () => {
  it("counts only a stored completed outcome as answered and never assumes an open call succeeded", () => {
    const summary = summariseCalls(
      [
        call("a"),
        call("b", { outcome: "transferred" }),
        call("c", { outcome: "missed", ended_at: null, usage_seconds: null }),
        call("d", { outcome: "failed", error_message: "boom" }),
        call("e", { outcome: "in_progress", started_at: "2026-12-09T03:30:00Z", ended_at: null, usage_seconds: null }),
        call("f", { outcome: "in_progress", started_at: "2026-12-08T20:00:00Z", ended_at: null, usage_seconds: null }),
      ],
      now,
    );
    expect(summary).toMatchObject({
      attempts: 6,
      answered: 1,
      transferred: 1,
      missed: 1,
      failed: 1,
      inProgress: 1,
      unresolved: 1,
      withError: 1,
    });
    // The open call is left out of the rate: 1 answered of 5 with a result.
    expect(summary.successRate).toBeCloseTo(0.2);
    expect(callResult(call("x", { outcome: "abandoned" }), now)).toBe("other");
  });

  it("keeps test and live records apart", () => {
    expect(matchesMode(true, "live")).toBe(false);
    expect(matchesMode(true, "test")).toBe(true);
    expect(matchesMode(false, "all")).toBe(true);
  });
});

describe("buildOperations", () => {
  const reservations: ReservationRow[] = [
    { id: "v1", restaurant_id: "r1", call_id: "chat1", source: "ai", status: "confirmed", created_at: "2026-12-08T23:00:00Z" },
    { id: "v2", restaurant_id: "r2", call_id: null, source: "manual", status: "pending", created_at: "2026-12-08T23:00:00Z" },
  ];
  const calls = [
    call("p1"),
    call("p2"),
    call("chat1", { access_source: "browser", purpose: "website_chat", usage_seconds: null }),
    call("old", { started_at: "2026-12-08T02:00:00Z", ended_at: "2026-12-08T02:01:00Z", usage_seconds: 60 }),
  ];
  const orders = [
    order("o1", { call_id: "p1" }),
    order("o2"),
    order("o3", { call_id: "early", created_at: "2026-12-08T22:10:00Z" }),
    order("o-old", { created_at: "2026-12-08T03:00:00Z" }),
  ];
  const report = buildOperations({
    calls,
    orders,
    reservations,
    linkedCalls: new Map<string, Pick<CallRow, "access_source" | "purpose">>([
      ...calls.map((row) => [row.id, row] as const),
      ["early", { access_source: "browser", purpose: "website_widget" }],
    ]),
    restaurants: [facts("r1"), facts("r2", { phone_number: null, lastCallAt: null })],
    range,
    timeZone: "Australia/Sydney",
    now,
  });

  it("counts only the chosen window and compares with the window before", () => {
    expect(report.calls.attempts).toBe(3);
    expect(report.previous.attempts).toBe(1);
    expect(report.orders.total).toBe(3);
    expect(report.previous.orders).toBe(1);
  });

  it("credits an order to a channel only through its linked conversation", () => {
    expect(report.orders.byOrigin).toEqual({ phone: 1, web_talk: 1, chat: 0, staff: 0, unlinked: 1 });
    expect(report.reservations.byOrigin).toMatchObject({ chat: 1, staff: 1 });
    const phone = report.conversion.find((row) => row.channel === "phone");
    expect(phone).toMatchObject({ conversations: 2, toOrder: 1, converted: 1, rate: 0.5 });
    const chat = report.conversion.find((row) => row.channel === "chat");
    expect(chat).toMatchObject({ conversations: 1, toReservation: 1, rate: 1 });
  });

  it("splits usage and activity per restaurant", () => {
    const [first, second] = report.restaurants;
    expect(first).toMatchObject({ attempts: 3, answered: 3, orders: 3, reservations: 1, aiMinutes: 6, previousAiMinutes: 1 });
    expect(second).toMatchObject({ attempts: 0, orders: 0, reservations: 1, hasNumber: false });
    expect(report.platform).toEqual({ restaurants: 2, live: 2, paused: 0, withNumber: 1 });
  });

  it("puts each call on its local calendar day", () => {
    expect(report.days).toEqual([{ day: "2026-12-09", calls: 3, orders: 3, reservations: 2 }]);
  });
});

describe("alerts", () => {
  const paid = (id: string, over: Partial<OrderRow> = {}) =>
    order(id, { status: "new", payment_status: "paid", paid_at: "2026-12-09T03:20:00Z", ...over });

  it("flags a paid order still new after 10 minutes, and nothing sooner or already accepted", () => {
    const flagged = unacknowledgedPaidOrders(
      [
        paid("late"),
        paid("recent", { paid_at: "2026-12-09T03:30:00Z" }),
        paid("accepted", { status: "accepted" }),
        paid("test", { source: "test" }),
        order("unpaid", { status: "new" }),
      ],
      now,
    );
    expect(flagged.map((row) => row.id)).toEqual(["late"]);
  });

  it("ranks by severity and does not call an unaccepted order a print failure", () => {
    const alerts = buildAlerts(
      {
        restaurants: [facts("r1"), facts("r2", { onboarding_step: 2, lastCallAt: "2026-11-20T00:00:00Z" })],
        wrongAddress: [],
        failedRequests: [{ restaurant_id: "r2", requested_number: "+61200000001" }],
        paidOrders: [paid("late")],
        waitingCallbacks: [{ restaurant_id: "r1" }, { restaurant_id: "r1" }],
        errorCalls24h: 2,
        staleCalls: 1,
        payoutsNeedingDetails: [],
      },
      now,
    );
    expect(alerts.map((alert) => alert.severity)).toEqual([
      "critical",
      "high",
      "high",
      "medium",
      "medium",
      "low",
      "low",
    ]);
    expect(alerts[0]?.text).toBe("Sample r1: 1 paid order still not accepted after 10 minutes");
    expect(alerts[0]?.evidence).toContain("not proof that printing failed");
    expect(alerts.find((alert) => alert.key === "callback-r1")?.text).toContain("2 callback requests");
  });
});

describe("service health", () => {
  const base = { key: "k", label: "Service", configuredNote: "", basis: "" };
  const status = (configured: boolean | null, lastSuccessAt: string | null, lastFailureAt: string | null) =>
    buildServiceHealth([{ ...base, configured, lastSuccessAt, lastFailureAt }], now)[0]?.status;

  it("reports keys in place as configured, never as verified", () => {
    expect(status(true, null, null)).toBe("configured_unverified");
    expect(status(false, "2026-12-09T00:00:00Z", null)).toBe("not_configured");
    expect(status(null, null, null)).toBe("unknown");
  });

  it("verifies only from recorded success, and ages it", () => {
    expect(status(true, "2026-12-08T00:00:00Z", null)).toBe("verified_recent");
    expect(status(true, "2026-11-20T00:00:00Z", null)).toBe("verified_stale");
    expect(status(true, "2026-12-08T00:00:00Z", "2026-12-09T00:00:00Z")).toBe("last_attempt_failed");
    expect(status(true, "2026-12-09T00:00:00Z", "2026-12-08T00:00:00Z")).toBe("verified_recent");
  });
});

describe("business figures", () => {
  it("places every order in exactly one money bucket", () => {
    const money = orderMoneySummary([
      order("a", { payment_status: "paid", paid_at: "2026-12-08T22:06:00Z" }),
      order("b"),
      order("c", { status: "cancelled", total_cents: 1000 }),
      order("d", { payment_status: "refunded", total_cents: 500, order_type: "delivery" }),
    ]);
    expect(money.placed).toEqual({ count: 4, cents: 9500 });
    expect(money.paidOnline.cents + money.pending.cents + money.cancelled.cents + money.refunded.cents).toBe(9500);
    expect(money.paidOnline).toEqual({ count: 1, cents: 4000 });
    expect(money.pickup).toEqual({ count: 2, cents: 8000 });
  });

  it("counts paying subscriptions only from active records, at list price excluding GST", () => {
    const summary = summariseSubscriptions(
      [
        { environment: "live", plan_key: "starter", status: "active", created_at: "2026-11-01T00:00:00Z", canceled_at: null },
        { environment: "live", plan_key: "complete", status: "trialing", created_at: "2026-12-08T20:00:00Z", canceled_at: null },
        { environment: "live", plan_key: "growth", status: "canceled", created_at: "2026-10-01T00:00:00Z", canceled_at: "2026-12-08T20:00:00Z" },
      ],
      { starter: 9900, growth: 12900, complete: 15900 },
      range.from,
      range.to,
    );
    expect(summary).toMatchObject({ activePaying: 1, trialing: 1, cancelled: 1, newInPeriod: 1, churnedInPeriod: 1 });
    expect(summary.mrrListExGstCents).toBe(9000);
    expect(summary.churnRate).toBe(0.5);
  });

  const rows = [
    { id: "r1", name: "Sample one", package: "starter", hasNumber: true, listPriceIncGstCents: 9900, aiSeconds: 600 * 60, previousAiSeconds: 100 * 60, textsSent: 80, orders: 12, paidOnlineCents: 30000 },
    { id: "r2", name: "Sample two", package: null, hasNumber: false, listPriceIncGstCents: null, aiSeconds: 0, previousAiSeconds: 0, textsSent: 0, orders: 0, paidOnlineCents: 0 },
  ];
  const model = { perMinuteCents: 5.5, perSmsCents: 8, numberMonthlyCents: 600 };
  const month = 365 / 12;

  it("models cost only from the rates entered and warns at 50, 75 and 100 percent", () => {
    const [first, second] = profitabilityRows(rows, model, month);
    // 600 min x 5.5c + 80 texts x 8c + $6 number = $45.40 against $90.00 excluding GST.
    expect(first).toMatchObject({ listExGstCents: 9000, costCents: 4540, marginCents: 4460, level: "watch", usageSpike: true });
    expect(second).toMatchObject({ listExGstCents: null, costCents: 0, marginCents: null, costShare: null, level: "unknown" });
    expect([0.49, 0.5, 0.75, 1].map(usageLevel)).toEqual(["ok", "watch", "warning", "over"]);
  });

  it("shows no cost, margin or warning without a cost model", () => {
    const none = modelProfit(
      { aiSeconds: 6000, textsSent: 5, hasNumber: true, listPriceIncGstCents: 9900 },
      { perMinuteCents: null, perSmsCents: null, numberMonthlyCents: null },
      month,
    );
    expect(none).toMatchObject({ costCents: null, marginCents: null, costShare: null, level: "unknown" });
  });

  it("sorts with unknown values last and exports unknowns as empty cells", () => {
    const table = profitabilityRows(rows, model, month);
    expect(sortRows(table, "marginCents", "asc").map((row) => row.id)).toEqual(["r1", "r2"]);
    expect(sortRows(table, "marginCents", "desc").map((row) => row.id)).toEqual(["r1", "r2"]);
    expect(sortRows(table, "name", "desc").map((row) => row.id)).toEqual(["r2", "r1"]);
    const csv = profitabilityCsv(table, (id) => id ?? "No package");
    expect(csv.headers).toHaveLength(14);
    expect(csv.rows[0]).toEqual(["Sample one", "starter", "90.00", 600, 100, "Yes", 80, "Yes", 12, "300.00", "45.40", "44.60", 50, "50% or more"]);
    expect(csv.rows[1]?.slice(1, 3)).toEqual(["No package", ""]);
    expect(csv.rows[1]?.[11]).toBe("");
  });
});

describe("dashboard address", () => {
  it("drops defaults and half-entered custom dates", () => {
    expect(
      cleanDashboardSearch({ tab: "operations", range: "7d", tz: "Australia/Sydney", mode: "live", from: "2026-12-01" }),
    ).toEqual({});
    expect(cleanDashboardSearch({ tab: "health", mode: "test", from: "2026-12-01", to: "2026-12-02" })).toEqual({
      tab: "health",
      mode: "test",
      from: "2026-12-01",
      to: "2026-12-02",
    });
  });
});
