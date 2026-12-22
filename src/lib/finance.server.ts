// Reads balances, payouts, and Stripe-reported charge fees from Stripe for Finance pages. Nothing moves money.
import type Stripe from "stripe";
import { requireAdminAccess } from "./admin-audit.server";
import {
  type Money,
  type OrderChargeLine,
  type PayoutLine,
  payoutStatus,
  sumByCurrency,
} from "./finance-rules";
import { type StripeEnv, resolveStripeClient } from "./stripe.server";

/** Throws unless the signed-in user is a 3onShift platform admin; returns the service client. */
export async function requireFinanceAdmin(userId: string) {
  return (await requireAdminAccess(userId, "finance")).db;
}

export type BalanceView = { available: Money[]; pending: Money[] };

/** Balance of one restaurant's payout account, or of 3onShift's own account when no account is given. */
export async function readBalance(env: StripeEnv, accountId?: string): Promise<BalanceView> {
  const stripe = await resolveStripeClient(env);
  const balance = await stripe.balance.retrieve(
    {},
    accountId ? { stripeAccount: accountId } : undefined,
  );
  return { available: sumByCurrency(balance.available), pending: sumByCurrency(balance.pending) };
}

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

/** Payouts to the restaurant's bank created since the given time, newest first (up to 100). */
export async function readPayouts(
  env: StripeEnv,
  accountId: string,
  sinceUnix: number,
): Promise<PayoutLine[]> {
  const stripe = await resolveStripeClient(env);
  const list = await stripe.payouts.list(
    { limit: 100, created: { gte: sinceUnix } },
    { stripeAccount: accountId },
  );
  return list.data.map((payout) => ({
    id: payout.id,
    cents: payout.amount,
    currency: payout.currency,
    status: payoutStatus(payout.status),
    createdAt: iso(payout.created),
    arrivesAt: iso(payout.arrival_date),
    failure: payout.failure_message ?? null,
  }));
}

type PaymentLookupRow = {
  order_id: string;
  restaurant_id: string;
  stripe_payment_intent_id: string | null;
  stripe_account_id: string | null;
  paid_at: string | null;
  orders: { order_number: string; customer_name: string } | null;
  restaurants: { name: string } | null;
};

function feeBreakdownFromBalanceTx(tx: Stripe.BalanceTransaction): {
  stripeFeeCents: number;
  processingFeeCents: number;
  taxFeeCents: number;
} {
  if (!tx.fee_details?.length) {
    return { stripeFeeCents: tx.fee, processingFeeCents: tx.fee, taxFeeCents: 0 };
  }
  const relevant = tx.fee_details.filter((detail) => detail.type !== "application_fee");
  const processingFeeCents = relevant
    .filter((detail) => detail.type !== "tax")
    .reduce((sum, detail) => sum + detail.amount, 0);
  const taxFeeCents = relevant
    .filter((detail) => detail.type === "tax")
    .reduce((sum, detail) => sum + detail.amount, 0);
  return {
    stripeFeeCents: processingFeeCents + taxFeeCents,
    processingFeeCents,
    taxFeeCents,
  };
}

/**
 * Reads Stripe-reported gross, Stripe fee, and net figures for paid online 3onShift orders.
 * Never estimates fees: every money figure comes directly from Stripe's BalanceTransaction.
 */
export async function readOrderCharges(
  env: StripeEnv,
  sinceUnix: number,
  restaurantId?: string,
): Promise<OrderChargeLine[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let query = supabaseAdmin
    .from("order_payments")
    .select(
      "order_id, restaurant_id, stripe_payment_intent_id, stripe_account_id, paid_at, orders(order_number, customer_name), restaurants(name)",
    )
    .eq("environment", env)
    .eq("status", "paid")
    .not("stripe_payment_intent_id", "is", null)
    .gte("paid_at", iso(sinceUnix))
    .order("paid_at", { ascending: false })
    .limit(100);

  if (restaurantId) {
    query = query.eq("restaurant_id", restaurantId);
  }

  const { data, error } = await query;
  if (error) throw new Error("Could not load paid orders");

  const rows = ((data ?? []) as unknown as PaymentLookupRow[]).filter((row) =>
    Boolean(row.stripe_payment_intent_id),
  );
  if (rows.length === 0) return [];

  const stripe = await resolveStripeClient(env);
  const results: OrderChargeLine[] = [];
  const batchSize = 10;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const settled = await Promise.all(
      batch.map(async (row) => {
        const intentId = row.stripe_payment_intent_id!;
        const intent = await stripe.paymentIntents.retrieve(
          intentId,
          { expand: ["latest_charge.balance_transaction"] },
          row.stripe_account_id ? { stripeAccount: row.stripe_account_id } : undefined,
        );
        const charge =
          intent.latest_charge && typeof intent.latest_charge === "object"
            ? intent.latest_charge
            : null;
        const tx =
          charge?.balance_transaction && typeof charge.balance_transaction === "object"
            ? charge.balance_transaction
            : null;
        if (!tx) return null;

        const fees = feeBreakdownFromBalanceTx(tx);
        const cardCountry =
          charge?.payment_method_details?.type === "card"
            ? (charge.payment_method_details.card?.country ?? null)
            : null;

        return {
          orderId: row.order_id,
          orderNumber: row.orders?.order_number ?? "Order",
          restaurantId: row.restaurant_id,
          restaurantName: row.restaurants?.name ?? "Restaurant",
          customerName: row.orders?.customer_name ?? "Customer",
          currency: tx.currency,
          grossCents: tx.amount,
          stripeFeeCents: fees.stripeFeeCents,
          processingFeeCents: fees.processingFeeCents,
          taxFeeCents: fees.taxFeeCents,
          cardCountry,
          netCents: tx.net,
          paidAt: row.paid_at ?? iso(tx.created),
          settlementTarget: row.stripe_account_id ? "restaurant_payout" : "platform_held",
        } satisfies OrderChargeLine;
      }),
    );

    for (const item of settled) {
      if (item) results.push(item);
    }
  }

  return results;
}
