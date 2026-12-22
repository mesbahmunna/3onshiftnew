// Reads balances and payouts from Stripe for the Finance pages. Nothing here moves money.
import { requireAdminAccess } from "./admin-audit.server";
import { type Money, type PayoutLine, payoutStatus, sumByCurrency } from "./finance-rules";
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
