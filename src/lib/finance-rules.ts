// Pure rules for the Finance pages, shared by the server and both screens.
import { formatMoney } from "./format";

export const FINANCE_PERIODS = ["30d", "90d", "12m"] as const;
export type FinancePeriod = (typeof FINANCE_PERIODS)[number];

export const PERIOD_LABELS: Record<FinancePeriod, string> = {
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "12m": "Last 12 months",
};

const PERIOD_DAYS: Record<FinancePeriod, number> = { "30d": 30, "90d": 90, "12m": 365 };

export function parsePeriod(value: unknown): FinancePeriod {
  return FINANCE_PERIODS.find((period) => period === value) ?? "30d";
}

/** Start of the period as the Unix seconds the payment provider filters by. */
export function periodStartUnix(period: FinancePeriod, nowMs: number): number {
  return Math.floor(nowMs / 1000) - PERIOD_DAYS[period] * 86_400;
}

export type Money = { currency: string; cents: number };

/** Adds amounts per currency; different currencies are never added together. */
export function sumByCurrency(items: ReadonlyArray<{ amount: number; currency: string }>): Money[] {
  const totals = new Map<string, number>();
  for (const item of items)
    totals.set(item.currency, (totals.get(item.currency) ?? 0) + item.amount);
  return [...totals].map(([currency, cents]) => ({ currency, cents }));
}

export type PayoutStatus = "paid" | "on_the_way" | "failed" | "cancelled";

/** The provider's "pending" and "in_transit" both mean the money has not reached the bank yet. */
export function payoutStatus(raw: string): PayoutStatus {
  if (raw === "paid") return "paid";
  if (raw === "failed") return "failed";
  if (raw === "canceled") return "cancelled";
  return "on_the_way";
}

export type PayoutLine = {
  id: string;
  cents: number;
  currency: string;
  status: PayoutStatus;
  createdAt: string;
  arrivesAt: string;
  failure: string | null;
};

/** Only payouts that reached the bank count as paid out. */
export function paidOutTotal(payouts: ReadonlyArray<PayoutLine>): Money[] {
  return sumByCurrency(
    payouts
      .filter((payout) => payout.status === "paid")
      .map((p) => ({ amount: p.cents, currency: p.currency })),
  );
}

/** The payout on its way that arrives soonest, if any. */
export function nextPayout(payouts: ReadonlyArray<PayoutLine>): PayoutLine | null {
  const upcoming = payouts.filter((payout) => payout.status === "on_the_way");
  upcoming.sort((a, b) => a.arrivesAt.localeCompare(b.arrivesAt));
  return upcoming[0] ?? null;
}

export type OrderChargeLine = {
  orderId: string;
  orderNumber: string;
  restaurantId: string;
  restaurantName: string;
  customerName: string;
  currency: string;
  grossCents: number;
  stripeFeeCents: number;
  processingFeeCents: number;
  taxFeeCents: number;
  cardCountry: string | null;
  netCents: number;
  paidAt: string;
  settlementTarget: "restaurant_payout" | "platform_held";
};

export type OrderChargeTotals = {
  count: number;
  gross: Money[];
  stripeFee: Money[];
  processingFee: Money[];
  taxFee: Money[];
  net: Money[];
  heldNet: Money[];
};

/** Totals gross sales, Stripe fees, and net received per currency without mixing currencies. */
export function summarizeOrderCharges(charges: ReadonlyArray<OrderChargeLine>): OrderChargeTotals {
  return {
    count: charges.length,
    gross: sumByCurrency(charges.map((c) => ({ amount: c.grossCents, currency: c.currency }))),
    stripeFee: sumByCurrency(
      charges.map((c) => ({ amount: c.stripeFeeCents, currency: c.currency })),
    ),
    processingFee: sumByCurrency(
      charges.map((c) => ({ amount: c.processingFeeCents, currency: c.currency })),
    ),
    taxFee: sumByCurrency(charges.map((c) => ({ amount: c.taxFeeCents, currency: c.currency }))),
    net: sumByCurrency(charges.map((c) => ({ amount: c.netCents, currency: c.currency }))),
    heldNet: sumByCurrency(
      charges
        .filter((c) => c.settlementTarget === "platform_held")
        .map((c) => ({ amount: c.netCents, currency: c.currency })),
    ),
  };
}

export function formatMoneyTotals(totals: ReadonlyArray<Money> | undefined): string {
  if (!totals) return "—";
  if (totals.length === 0) return formatMoney(0, "aud");
  return totals.map((total) => formatMoney(total.cents, total.currency)).join(" + ");
}

/** Describes how Stripe broke down its fee (processing + GST tax + observed %) from reported figures. */
export function formatStripeFeeBreakdown(
  processingFee: ReadonlyArray<Money> | undefined,
  taxFee: ReadonlyArray<Money> | undefined,
  gross?: ReadonlyArray<Money> | undefined,
  stripeFee?: ReadonlyArray<Money> | undefined,
): string {
  if (!processingFee || !taxFee || (processingFee.length === 0 && taxFee.length === 0)) {
    return "Reported directly by Stripe";
  }
  const hasProcessing = processingFee.some((m) => m.cents > 0);
  const hasTax = taxFee.some((m) => m.cents > 0);
  const parts: string[] = [];
  if (hasProcessing) parts.push(`${formatMoneyTotals(processingFee)} processing`);
  if (hasTax) parts.push(`${formatMoneyTotals(taxFee)} GST`);
  if (
    gross?.length === 1 &&
    stripeFee?.length === 1 &&
    gross[0]!.currency === stripeFee[0]!.currency &&
    gross[0]!.cents > 0
  ) {
    parts.push(`${((stripeFee[0]!.cents / gross[0]!.cents) * 100).toFixed(2)}%`);
  }
  return parts.length > 0 ? parts.join(" + ") : "Reported directly by Stripe";
}
