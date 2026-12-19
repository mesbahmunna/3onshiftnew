// Pure mapping from a Stripe subscription (webhook JSON, snake_case) to a restaurant_subscriptions row.
import {
  extractSubscriptionPeriodBounds,
  parsePlanId,
  planFromLookupKey,
  type SubscriptionPlanId,
} from "@/lib/subscription-rules";

export const STORED_SUBSCRIPTION_STATUSES = [
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
] as const;
export type StoredSubscriptionStatus = (typeof STORED_SUBSCRIPTION_STATUSES)[number];

export type StripeSubscriptionPayload = {
  id: string;
  status?: string | null;
  customer?: string | { id: string } | null;
  metadata?: Record<string, string | undefined> | null;
  cancel_at_period_end?: boolean | null;
  canceled_at?: number | null;
  latest_invoice?: string | { id: string } | null;
  current_period_start?: number | null;
  current_period_end?: number | null;
  items?: {
    data?: ReadonlyArray<{
      current_period_start?: number | null;
      current_period_end?: number | null;
      price?: { id?: string; lookup_key?: string | null; metadata?: Record<string, string | undefined> | null } | null;
    }>;
  };
};

export type SubscriptionRowPatch = {
  restaurantId: string | null;
  planKey: SubscriptionPlanId | null;
  priceLookupKey: string | null;
  row: {
    stripe_subscription_id: string;
    stripe_customer_id: string | null;
    status: StoredSubscriptionStatus;
    current_period_start: string | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    canceled_at: string | null;
    latest_invoice_id: string | null;
  };
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

/**
 * The plan comes from the price's stable lookup key (same in test and live), never from product IDs.
 * `forceCanceled` is for customer.subscription.deleted, which is final whatever status the payload carries.
 */
export function mapStripeSubscription(
  subscription: StripeSubscriptionPayload,
  opts: { forceCanceled?: boolean } = {},
): SubscriptionRowPatch {
  const price = subscription.items?.data?.[0]?.price ?? null;
  const lookupKey = price?.lookup_key || price?.metadata?.["external_lookup_key"] || price?.metadata?.["lovable_external_id"] || null;
  const planKey = planFromLookupKey(lookupKey) ?? parsePlanId(subscription.metadata?.["plan_key"]);
  const rawRestaurant = subscription.metadata?.["restaurant_id"] ?? subscription.metadata?.["restaurantId"];
  const restaurantId = rawRestaurant && UUID_RE.test(rawRestaurant) ? rawRestaurant : null;
  const known = STORED_SUBSCRIPTION_STATUSES.find((s) => s === subscription.status);
  const status: StoredSubscriptionStatus = opts.forceCanceled ? "canceled" : (known ?? "incomplete");
  const { currentPeriodStart, currentPeriodEnd } = extractSubscriptionPeriodBounds(subscription);
  return {
    restaurantId,
    planKey,
    priceLookupKey: lookupKey,
    row: {
      stripe_subscription_id: subscription.id,
      stripe_customer_id: idOf(subscription.customer),
      status,
      current_period_start: currentPeriodStart,
      current_period_end: currentPeriodEnd,
      cancel_at_period_end: subscription.cancel_at_period_end === true,
      canceled_at:
        typeof subscription.canceled_at === "number"
          ? new Date(subscription.canceled_at * 1000).toISOString()
          : null,
      latest_invoice_id: idOf(subscription.latest_invoice),
    },
  };
}

/** A retried or out-of-order event must not overwrite newer saved state. */
export function isStaleEvent(eventCreatedUnix: number, lastSyncedAt: string | null): boolean {
  if (!lastSyncedAt) return false;
  const last = Date.parse(lastSyncedAt);
  return Number.isFinite(last) && eventCreatedUnix * 1000 < last;
}

/** Stripe API dahlia nests the subscription under invoice.parent; older payloads keep it top-level. */
export function invoiceSubscriptionId(invoice: {
  subscription?: string | { id: string } | null;
  parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null;
}): string | null {
  return idOf(invoice.parent?.subscription_details?.subscription) ?? idOf(invoice.subscription);
}

export type BillingSnapshot = {
  status: string;
  planKey: SubscriptionPlanId | null;
  cancelAtPeriodEnd: boolean;
};
export type BillingAlert = { eventKey: string; title: string; body: string };

const LIVE_STATUSES = ["active", "trialing", "past_due"];
const PAID_STATUSES = ["active", "trialing"];
const ENDED_STATUSES = ["canceled", "unpaid", "incomplete_expired"];
const PLAN_RANK: Record<SubscriptionPlanId, number> = { starter: 1, growth: 2, complete: 3 };
const PLAN_NAME: Record<SubscriptionPlanId, string> = { starter: "Starter", growth: "Growth", complete: "Complete" };

/**
 * Which billing alerts a saved state change deserves. An unchanged refresh yields none,
 * a scheduled cancellation is never reported as an ended subscription, and a failed
 * renewal is reported as a payment problem, not as lost access.
 */
export function billingAlertsForTransition(
  previous: BillingSnapshot | null,
  next: BillingSnapshot,
  restaurantName: string,
): BillingAlert[] {
  const alerts: BillingAlert[] = [];
  const wasLive = previous !== null && LIVE_STATUSES.includes(previous.status);
  const isLive = LIVE_STATUSES.includes(next.status);
  const plan = next.planKey ? PLAN_NAME[next.planKey] : "plan";

  if (!wasLive && PAID_STATUSES.includes(next.status)) {
    alerts.push({
      eventKey: "subscription.started",
      title: `${plan} subscription started`,
      body: `${restaurantName} is now on the ${plan} plan.`,
    });
    return alerts;
  }
  if (wasLive && ENDED_STATUSES.includes(next.status)) {
    alerts.push({
      eventKey: "subscription.ended",
      title: "Subscription ended",
      body: `${restaurantName}'s paid plan has ended. Data and history are kept.`,
    });
    return alerts;
  }
  if (!previous || !wasLive || !isLive) return alerts;

  if (previous.status !== "past_due" && next.status === "past_due") {
    alerts.push({
      eventKey: "subscription.payment_issue",
      title: "Subscription payment failed",
      body: `A payment for ${restaurantName} failed. Access continues while the payment is retried.`,
    });
  } else if (previous.status === "past_due" && PAID_STATUSES.includes(next.status)) {
    alerts.push({
      eventKey: "subscription.payment_issue",
      title: "Subscription payment recovered",
      body: `The overdue payment for ${restaurantName} has been paid.`,
    });
  }
  if (previous.planKey && next.planKey && previous.planKey !== next.planKey) {
    const up = PLAN_RANK[next.planKey] > PLAN_RANK[previous.planKey];
    alerts.push({
      eventKey: up ? "subscription.upgraded" : "subscription.downgrade",
      title: up ? `Upgraded to ${plan}` : `Now on the ${plan} plan`,
      body: `${restaurantName} moved from ${PLAN_NAME[previous.planKey]} to ${plan}.`,
    });
  }
  if (previous.cancelAtPeriodEnd !== next.cancelAtPeriodEnd) {
    alerts.push({
      eventKey: "subscription.cancellation",
      title: next.cancelAtPeriodEnd ? "Cancellation scheduled" : "Cancellation undone",
      body: next.cancelAtPeriodEnd
        ? `${restaurantName}'s plan will not renew and stays active until the period ends.`
        : `${restaurantName}'s plan will renew as usual.`,
    });
  }
  return alerts;
}
