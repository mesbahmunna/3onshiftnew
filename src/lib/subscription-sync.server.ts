// Writes Stripe-derived subscription state. Called only from the signature-verified payments webhook.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { StripeEnv, VerifiedStripeEvent } from "@/lib/stripe.server";
import { notifyBilling } from "@/lib/billing-notify.server";
import { parsePlanId } from "@/lib/subscription-rules";
import {
  type BillingSnapshot,
  billingAlertsForTransition,
  invoiceSubscriptionId,
  isStaleEvent,
  mapStripeSubscription,
} from "@/lib/subscription-sync";

const ROW = "id, restaurant_id, last_synced_at, status, plan_key, cancel_at_period_end, scheduled_plan_key";

async function alertTransition(
  event: VerifiedStripeEvent,
  env: StripeEnv,
  restaurantId: string,
  previous: BillingSnapshot | null,
  next: BillingSnapshot,
) {
  const { data } = await supabaseAdmin.from("restaurants").select("name").eq("id", restaurantId).maybeSingle();
  for (const alert of billingAlertsForTransition(previous, next, data?.name ?? "The restaurant")) {
    await notifyBilling({ env, restaurantId, stripeEventId: event.id, ...alert });
  }
}

function fail(step: string, message: string): never {
  throw new Error(`subscription sync ${step}: ${message}`);
}

async function syncSubscription(event: VerifiedStripeEvent, env: StripeEnv, forceCanceled: boolean) {
  const mapped = mapStripeSubscription(event.data.object, { forceCanceled });
  const syncedAt = new Date(event.created * 1000).toISOString();
  // A payload without an invoice must not erase the one already saved.
  const { latest_invoice_id: latestInvoiceId, ...state } = mapped.row;
  const patch = {
    ...state,
    ...(latestInvoiceId ? { latest_invoice_id: latestInvoiceId } : {}),
    last_synced_at: syncedAt,
    ...(mapped.planKey && mapped.priceLookupKey
      ? { plan_key: mapped.planKey, price_lookup_key: mapped.priceLookupKey }
      : {}),
  };

  const apply = async (): Promise<"done" | "missing"> => {
    const existing = await supabaseAdmin
      .from("restaurant_subscriptions")
      .select(ROW)
      .eq("environment", env)
      .eq("stripe_subscription_id", mapped.row.stripe_subscription_id)
      .maybeSingle();
    if (existing.error) fail("read", existing.error.message);
    let target = existing.data;

    if (!target && mapped.restaurantId) {
      // Adopt the row the checkout started for this restaurant, if it is still waiting.
      const pending = await supabaseAdmin
        .from("restaurant_subscriptions")
        .select(ROW)
        .eq("environment", env)
        .eq("restaurant_id", mapped.restaurantId)
        .eq("status", "incomplete")
        .is("stripe_subscription_id", null)
        .maybeSingle();
      if (pending.error) fail("read pending", pending.error.message);
      target = pending.data;
    }

    if (!target) return "missing";
    if (isStaleEvent(event.created, target.last_synced_at)) return "done";
    const planKey = mapped.planKey ?? parsePlanId(target.plan_key);
    // A scheduled downgrade is finished once the subscription is on that plan.
    const scheduleDone = target.scheduled_plan_key !== null && target.scheduled_plan_key === planKey;
    const updated = await supabaseAdmin
      .from("restaurant_subscriptions")
      .update({ ...patch, ...(scheduleDone ? { scheduled_plan_key: null, scheduled_change_at: null } : {}) })
      .eq("id", target.id);
    if (updated.error) fail("update", updated.error.message);
    await alertTransition(
      event,
      env,
      target.restaurant_id,
      { status: target.status, planKey: parsePlanId(target.plan_key), cancelAtPeriodEnd: target.cancel_at_period_end },
      { status: mapped.row.status, planKey, cancelAtPeriodEnd: mapped.row.cancel_at_period_end },
    );
    return "done";
  };

  if ((await apply()) === "done") return;

  if (!mapped.restaurantId || !mapped.planKey || !mapped.priceLookupKey) {
    console.error("Subscription event without a known restaurant or plan", event.type, event.id);
    return;
  }
  const inserted = await supabaseAdmin.from("restaurant_subscriptions").insert({
    ...mapped.row,
    restaurant_id: mapped.restaurantId,
    environment: env,
    plan_key: mapped.planKey,
    price_lookup_key: mapped.priceLookupKey,
    last_synced_at: syncedAt,
  });
  if (!inserted.error) {
    await alertTransition(event, env, mapped.restaurantId, null, {
      status: mapped.row.status,
      planKey: mapped.planKey,
      cancelAtPeriodEnd: mapped.row.cancel_at_period_end,
    });
    return;
  }
  // A parallel delivery saved the row first: apply this event to it instead.
  if (inserted.error.code === "23505" && (await apply()) === "done") return;
  fail("insert", inserted.error.message);
}

async function linkCheckout(event: VerifiedStripeEvent, env: StripeEnv) {
  const session = event.data.object;
  if (session.mode !== "subscription" || typeof session.id !== "string") return;
  const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
  if (!subscriptionId) return;

  const bySubscription = await supabaseAdmin
    .from("restaurant_subscriptions")
    .select("id")
    .eq("environment", env)
    .eq("stripe_subscription_id", subscriptionId)
    .maybeSingle();
  if (bySubscription.error) fail("checkout read", bySubscription.error.message);
  // Status and paid access always come from the subscription events, never from this one.
  const linked = bySubscription.data
    ? await supabaseAdmin
        .from("restaurant_subscriptions")
        .update({ stripe_checkout_session_id: session.id })
        .eq("id", bySubscription.data.id)
        .is("stripe_checkout_session_id", null)
    : await supabaseAdmin
        .from("restaurant_subscriptions")
        .update({ stripe_subscription_id: subscriptionId, stripe_customer_id: customerId ?? null })
        .eq("environment", env)
        .eq("stripe_checkout_session_id", session.id)
        .is("stripe_subscription_id", null);
  if (linked.error && linked.error.code !== "23505") fail("checkout link", linked.error.message);
}

async function expireCheckout(event: VerifiedStripeEvent, env: StripeEnv) {
  const session = event.data.object;
  if (typeof session.id !== "string") return;
  const result = await supabaseAdmin
    .from("restaurant_subscriptions")
    .update({ status: "incomplete_expired", last_synced_at: new Date(event.created * 1000).toISOString() })
    .eq("environment", env)
    .eq("stripe_checkout_session_id", session.id)
    .eq("status", "incomplete")
    .is("stripe_subscription_id", null);
  if (result.error) fail("checkout expire", result.error.message);
}

async function recordInvoice(event: VerifiedStripeEvent, env: StripeEnv) {
  const invoice = event.data.object;
  const subscriptionId = invoiceSubscriptionId(invoice);
  if (!subscriptionId || typeof invoice.id !== "string") return;
  const result = await supabaseAdmin
    .from("restaurant_subscriptions")
    .update({ latest_invoice_id: invoice.id })
    .eq("environment", env)
    .eq("stripe_subscription_id", subscriptionId);
  if (result.error) fail("invoice", result.error.message);
  if (event.type !== "invoice.paid" || invoice.billing_reason !== "subscription_cycle") return;
  const { data: row } = await supabaseAdmin
    .from("restaurant_subscriptions")
    .select("restaurant_id")
    .eq("environment", env)
    .eq("stripe_subscription_id", subscriptionId)
    .maybeSingle();
  if (!row) return;
  await notifyBilling({
    env,
    restaurantId: row.restaurant_id,
    stripeEventId: event.id,
    eventKey: "subscription.renewal_paid",
    title: "Subscription renewed",
    body: "This month's subscription payment was received.",
  });
}

async function recordRefund(event: VerifiedStripeEvent, env: StripeEnv) {
  const charge = event.data.object;
  const customerId = typeof charge.customer === "string" ? charge.customer : charge.customer?.id;
  if (!customerId) return;
  const { data: row } = await supabaseAdmin
    .from("restaurant_subscriptions")
    .select("restaurant_id")
    .eq("environment", env)
    .eq("stripe_customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  // A refund for a customer with no subscription here is a guest order payment, not billing.
  if (!row) return;
  await notifyBilling({
    env,
    restaurantId: row.restaurant_id,
    stripeEventId: event.id,
    eventKey: "subscription.refund",
    title: "Subscription refund confirmed",
    body: "A refund on a subscription payment has been confirmed.",
    metadata: { amount_refunded: typeof charge.amount_refunded === "number" ? charge.amount_refunded : 0 },
  });
}

export async function handleBillingEvent(event: VerifiedStripeEvent, env: StripeEnv): Promise<void> {
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
      await syncSubscription(event, env, false);
      break;
    case "customer.subscription.deleted":
      await syncSubscription(event, env, true);
      break;
    case "checkout.session.completed":
      await linkCheckout(event, env);
      break;
    case "checkout.session.expired":
      await expireCheckout(event, env);
      break;
    case "invoice.paid":
    case "invoice.payment_failed":
    case "invoice.payment_action_required":
      await recordInvoice(event, env);
      break;
    case "charge.refunded":
      await recordRefund(event, env);
      break;
    default:
      // Schedule and async checkout events are verified; plan changes reach us as subscription updates.
      console.log("Payments webhook: no handler for", event.type);
  }
}
