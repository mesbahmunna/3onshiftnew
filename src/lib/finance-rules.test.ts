import { describe, expect, it } from "vitest";
import {
  type OrderChargeLine,
  type PayoutLine,
  formatStripeFeeBreakdown,
  nextPayout,
  paidOutTotal,
  parsePeriod,
  payoutStatus,
  periodStartUnix,
  sumByCurrency,
  summarizeOrderCharges,
} from "./finance-rules";

const line = (over: Partial<PayoutLine>): PayoutLine => ({
  id: "po_1",
  cents: 1000,
  currency: "aud",
  status: "paid",
  createdAt: "2026-12-01T00:00:00.000Z",
  arrivesAt: "2026-12-03T00:00:00.000Z",
  failure: null,
  ...over,
});

describe("finance rules", () => {
  it("never adds different currencies together", () => {
    expect(
      sumByCurrency([
        { amount: 500, currency: "aud" },
        { amount: 250, currency: "aud" },
        { amount: 900, currency: "nzd" },
      ]),
    ).toEqual([
      { currency: "aud", cents: 750 },
      { currency: "nzd", cents: 900 },
    ]);
  });

  it("counts only payouts that reached the bank as paid out", () => {
    const payouts = [
      line({ cents: 41250 }),
      line({ id: "po_2", cents: 9000, status: "on_the_way" }),
      line({ id: "po_3", cents: 7000, status: "failed" }),
    ];
    expect(paidOutTotal(payouts)).toEqual([{ currency: "aud", cents: 41250 }]);
  });

  it("treats pending and in-transit payouts as on the way", () => {
    expect(payoutStatus("pending")).toBe("on_the_way");
    expect(payoutStatus("in_transit")).toBe("on_the_way");
    expect(payoutStatus("paid")).toBe("paid");
    expect(payoutStatus("failed")).toBe("failed");
    expect(payoutStatus("canceled")).toBe("cancelled");
  });

  it("picks the soonest payout still on its way as the next payout", () => {
    const payouts = [
      line({ id: "late", status: "on_the_way", arrivesAt: "2026-12-12T00:00:00.000Z" }),
      line({ id: "soon", status: "on_the_way", arrivesAt: "2026-12-10T00:00:00.000Z" }),
      line({ id: "done", status: "paid", arrivesAt: "2026-12-01T00:00:00.000Z" }),
    ];
    expect(nextPayout(payouts)?.id).toBe("soon");
    expect(nextPayout([line({})])).toBeNull();
  });

  it("starts each period the right number of days back", () => {
    const now = Date.UTC(2026, 11, 9);
    expect(periodStartUnix("30d", now)).toBe(now / 1000 - 30 * 86_400);
    expect(periodStartUnix("12m", now)).toBe(now / 1000 - 365 * 86_400);
    expect(parsePeriod("90d")).toBe("90d");
    expect(parsePeriod("forever")).toBe("30d");
  });

  it("summarizes gross sales, Stripe fees, and net received per currency", () => {
    const baseCharge: OrderChargeLine = {
      orderId: "ord_1",
      orderNumber: "DL-1",
      restaurantId: "rest_1",
      restaurantName: "ABC",
      customerName: "Sam",
      currency: "aud",
      grossCents: 12000,
      stripeFeeCents: 450,
      processingFeeCents: 409,
      taxFeeCents: 41,
      cardCountry: "US",
      netCents: 11550,
      paidAt: "2026-12-22T04:00:00.000Z",
      settlementTarget: "platform_held",
    };
    const summary = summarizeOrderCharges([
      baseCharge,
      { ...baseCharge, orderId: "ord_2", settlementTarget: "restaurant_payout" },
      {
        ...baseCharge,
        orderId: "ord_3",
        currency: "nzd",
        grossCents: 5000,
        stripeFeeCents: 200,
        processingFeeCents: 182,
        taxFeeCents: 18,
        netCents: 4800,
      },
    ]);
    expect(summary.count).toBe(3);
    expect(summary.gross).toEqual([
      { currency: "aud", cents: 24000 },
      { currency: "nzd", cents: 5000 },
    ]);
    expect(summary.stripeFee).toEqual([
      { currency: "aud", cents: 900 },
      { currency: "nzd", cents: 200 },
    ]);
    expect(summary.processingFee).toEqual([
      { currency: "aud", cents: 818 },
      { currency: "nzd", cents: 182 },
    ]);
    expect(summary.taxFee).toEqual([
      { currency: "aud", cents: 82 },
      { currency: "nzd", cents: 18 },
    ]);
    expect(summary.net).toEqual([
      { currency: "aud", cents: 23100 },
      { currency: "nzd", cents: 4800 },
    ]);
    expect(summary.heldNet).toEqual([
      { currency: "aud", cents: 11550 },
      { currency: "nzd", cents: 4800 },
    ]);
    expect(
      formatStripeFeeBreakdown(
        [{ currency: "aud", cents: 818 }],
        [{ currency: "aud", cents: 82 }],
        [{ currency: "aud", cents: 24000 }],
        [{ currency: "aud", cents: 900 }],
      ),
    ).toBe("$8.18 processing + $0.82 GST + 3.75%");
  });
});
