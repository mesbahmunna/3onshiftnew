// Online payment for a guest order: the link in the order text, the pay page and what Stripe confirms. Server only.
import type Stripe from "stripe";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  type PayPageState,
  MIN_PAYABLE_CENTS,
  PAYMENT_LINK_HOURS,
  cardFeeCents,
  paymentLinkUrl,
  payPageState,
  sessionIsPaid,
} from "@/lib/order-payment-rules";
import { payoutState } from "@/lib/payout-rules";
import { syncPayoutAccount } from "@/lib/payouts.server";
import { type StripeEnv, type VerifiedStripeEvent, resolveStripeClient } from "@/lib/stripe.server";
import { buildPaymentsEnv } from "@/lib/subscriptions.server";

async function hashToken(token: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** The restaurant's payout account when Stripe says it can be paid right now, otherwise null. */
async function verifiedPayoutAccount(env: StripeEnv, restaurantId: string): Promise<string | null> {
  try {
    const { data: account } = await supabaseAdmin
      .from("restaurant_payout_accounts")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .eq("environment", env)
      .maybeSingle();
    if (!account || !account.details_submitted) return null;
    // Stripe decides whether the restaurant can be paid: re-read it rather than trusting the saved copy.
    const fresh = await syncPayoutAccount(env, account);
    const ready =
      payoutState({
        detailsSubmitted: fresh.details_submitted,
        chargesEnabled: fresh.charges_enabled,
        payoutsEnabled: fresh.payouts_enabled,
        requirementsDue: fresh.requirements_due,
      }) === "ready";
    return ready ? fresh.stripe_account_id : null;
  } catch {
    return null;
  }
}

/**
 * Creates the one payment link for an order, for the amount saved on the order.
 * Paid to the restaurant's verified payout account, or held by 3onShift when it has none.
 * Returns null when payments are not set up for this build; never throws.
 */
export async function createOrderPaymentLink(order: {
  id: string;
  restaurant_id: string;
  total_cents: number;
}): Promise<{ url: string; expiresAt: string } | null> {
  try {
    const env = buildPaymentsEnv();
    if (!env || order.total_cents < MIN_PAYABLE_CENTS) return null;
    const destination = await verifiedPayoutAccount(env, order.restaurant_id);

    const token = newToken();
    const url = paymentLinkUrl(env, token);
    const expiresAt = new Date(Date.now() + PAYMENT_LINK_HOURS * 60 * 60 * 1000).toISOString();
    const { error } = await supabaseAdmin.from("order_payments").insert({
      order_id: order.id,
      restaurant_id: order.restaurant_id,
      environment: env,
      token_hash: await hashToken(token),
      payment_url: url,
      amount_cents: order.total_cents,
      // No verified payout account: 3onShift holds the payment and passes it on (the owner's choice).
      stripe_account_id: destination,
      fee_cents: destination ? cardFeeCents(order.total_cents) : 0,
      expires_at: expiresAt,
    });
    // One link per order: updating an open link keeps the snapshot intact while enabling manual copy.
    if (error) return null;
    return { url, expiresAt };
  } catch (error) {
    console.error(
      "Payment link could not be created",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

/**
 * Returns the active payment link URL for an order, issuing or refreshing an open token
 * when an older order only saved its token hash. Never modifies paid/refunded/cancelled orders.
 */
export async function getOrderPaymentLinkForStaff(
  orderId: string,
  restaurantId: string,
): Promise<{ url: string }> {
  const { data: order, error: orderErr } = await supabaseAdmin
    .from("orders")
    .select("id, restaurant_id, total_cents, source, status, payment_status")
    .eq("id", orderId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (orderErr || !order) throw new Error("Order not found.");
  if (order.source === "test") throw new Error("Test orders do not have a payment link.");
  if (order.status === "cancelled") throw new Error("Cancelled orders cannot be paid online.");
  if (order.payment_status === "paid") throw new Error("This order has already been paid.");
  if (order.payment_status === "refunded") throw new Error("This order has been refunded.");
  if (order.total_cents < MIN_PAYABLE_CENTS) {
    throw new Error("Order total is below the minimum payable card amount.");
  }

  const { data: existing } = await supabaseAdmin
    .from("order_payments")
    .select("id, status, payment_url, expires_at")
    .eq("order_id", order.id)
    .maybeSingle();

  if (existing) {
    if (existing.status !== "open") {
      throw new Error("This payment link is no longer open.");
    }
    const stillValid = new Date(existing.expires_at).getTime() > Date.now();
    if (existing.payment_url && stillValid) {
      return { url: existing.payment_url };
    }

    const env = buildPaymentsEnv();
    if (!env) throw new Error("Online payments are not configured.");
    const token = newToken();
    const url = paymentLinkUrl(env, token);
    const expiresAt = new Date(Date.now() + PAYMENT_LINK_HOURS * 60 * 60 * 1000).toISOString();
    const { error: updateErr } = await supabaseAdmin
      .from("order_payments")
      .update({
        token_hash: await hashToken(token),
        payment_url: url,
        expires_at: expiresAt,
      })
      .eq("id", existing.id)
      .eq("status", "open");
    if (updateErr) throw new Error(updateErr.message);

    await markPaymentLinkSent(order.id, expiresAt);
    return { url };
  }

  const created = await createOrderPaymentLink(order);
  if (!created) {
    throw new Error("Online payments are not configured.");
  }
  await markPaymentLinkSent(order.id, created.expiresAt);
  return { url: created.url };
}

/** The text with the link went out: the order now shows "Payment link sent". */
export async function markPaymentLinkSent(orderId: string, expiresAt: string) {
  await supabaseAdmin
    .from("orders")
    .update({ payment_status: "link_sent", payment_link_expires_at: expiresAt })
    .eq("id", orderId)
    .eq("payment_status", "unpaid");
}

/** The text could not be sent, so nobody holds the link: remove it. */
export async function discardPaymentLink(orderId: string) {
  await supabaseAdmin
    .from("order_payments")
    .delete()
    .eq("order_id", orderId)
    .eq("status", "open")
    .is("stripe_checkout_session_id", null);
}

type PaymentRow = NonNullable<Awaited<ReturnType<typeof readPaymentByToken>>>;

async function readPaymentByToken(token: string) {
  const { data } = await supabaseAdmin
    .from("order_payments")
    .select("*")
    .eq("token_hash", await hashToken(token))
    .maybeSingle();
  return data;
}

async function markPaid(
  payment: { id: string; order_id: string; restaurant_id: string; amount_cents: number },
  session: { id: string; payment_intent?: string | Stripe.PaymentIntent | null },
) {
  const paidAt = new Date().toISOString();
  const intent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? null);
  // Only the first confirmation changes anything, so the webhook and the pay page can both report it.
  const { data: changed } = await supabaseAdmin
    .from("order_payments")
    .update({
      status: "paid",
      paid_at: paidAt,
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id: intent,
    })
    .eq("id", payment.id)
    .eq("status", "open")
    .select("id");
  if (!changed?.length) return;
  await supabaseAdmin
    .from("orders")
    .update({ payment_status: "paid", paid_at: paidAt })
    .eq("id", payment.order_id)
    .neq("payment_status", "paid");
  // Sent only on the first confirmation; the text itself never throws, so a failed text leaves the order paid.
  const { sendPaymentConfirmationText } = await import("@/lib/order-text.server");
  await sendPaymentConfirmationText(payment.order_id, payment.amount_cents);
  const { dispatchOrderPaidToGhl } = await import("@/lib/ghl-outbound.server");
  await dispatchOrderPaidToGhl({
    restaurantId: payment.restaurant_id,
    orderId: payment.order_id,
    paymentId: payment.id,
    amountCents: payment.amount_cents,
    paidAt,
  });
}

const stripeRequestOptions = (accountId: string | null): Stripe.RequestOptions | undefined =>
  accountId ? { stripeAccount: accountId } : undefined;

/** Asks Stripe about the payment page already opened for this link and records a completed payment. */
async function reconcile(payment: PaymentRow): Promise<PaymentRow> {
  if (
    payment.status !== "open" ||
    !payment.stripe_checkout_session_id ||
    payment.environment !== buildPaymentsEnv()
  )
    return payment;
  const stripe = await resolveStripeClient(payment.environment);
  const session = await stripe.checkout.sessions.retrieve(
    payment.stripe_checkout_session_id,
    {},
    stripeRequestOptions(payment.stripe_account_id),
  );
  if (!sessionIsPaid(session)) return payment;
  await markPaid(payment, session);
  return { ...payment, status: "paid" };
}

export type PayPage =
  | { found: false }
  | {
      found: true;
      state: PayPageState | "wrong_site";
      stripeAccountId: string | null;
      restaurantName: string;
      restaurantPhone: string;
      orderNumber: string;
      orderType: string;
      totalCents: number;
      items: { name: string; quantity: number; lineTotalCents: number }[];
    };

export async function readPayPage(token: string): Promise<PayPage> {
  let payment = await readPaymentByToken(token);
  if (!payment) return { found: false };
  try {
    payment = await reconcile(payment);
  } catch (error) {
    console.error("Payment check failed", error instanceof Error ? error.message : error);
  }
  const [{ data: order }, { data: restaurant }, { data: items }] = await Promise.all([
    supabaseAdmin
      .from("orders")
      .select("order_number, order_type, status, payment_status")
      .eq("id", payment.order_id)
      .maybeSingle(),
    supabaseAdmin
      .from("restaurants")
      .select("name, phone")
      .eq("id", payment.restaurant_id)
      .maybeSingle(),
    supabaseAdmin
      .from("order_items")
      .select("name, quantity, line_total_cents")
      .eq("order_id", payment.order_id)
      .order("created_at"),
  ]);
  if (!order || !restaurant) return { found: false };
  const state = payPageState({
    paymentStatus: payment.status === "open" ? order.payment_status : payment.status,
    orderStatus: order.status,
    expiresAt: payment.expires_at,
  });
  return {
    found: true,
    state: state === "open" && payment.environment !== buildPaymentsEnv() ? "wrong_site" : state,
    stripeAccountId: payment.stripe_account_id ?? null,
    restaurantName: restaurant.name,
    restaurantPhone: restaurant.phone ?? "",
    orderNumber: order.order_number,
    orderType: order.order_type,
    totalCents: payment.amount_cents,
    items: (items ?? []).map((item) => ({
      name: item.name,
      quantity: item.quantity,
      lineTotalCents: item.line_total_cents,
    })),
  };
}

/** Opens (or reopens) Stripe's payment form for this link and returns what the page needs to show it. */
export async function startOrderCheckout(token: string): Promise<string> {
  const payment = await readPaymentByToken(token);
  if (!payment) throw new Error("This payment link is not valid.");
  const env: StripeEnv = payment.environment === "live" ? "live" : "sandbox";
  if (env !== buildPaymentsEnv()) throw new Error("This payment link cannot be opened here.");
  const [{ data: order }, { data: restaurant }] = await Promise.all([
    supabaseAdmin
      .from("orders")
      .select("order_number, status, payment_status")
      .eq("id", payment.order_id)
      .maybeSingle(),
    supabaseAdmin.from("restaurants").select("name").eq("id", payment.restaurant_id).maybeSingle(),
  ]);
  if (!order || !restaurant) throw new Error("This payment link is not valid.");
  const state = payPageState({
    paymentStatus: payment.status === "open" ? order.payment_status : payment.status,
    orderStatus: order.status,
    expiresAt: payment.expires_at,
  });
  if (state !== "open") throw new Error("This order can no longer be paid online.");

  const stripe = await resolveStripeClient(env);
  const accountOptions = stripeRequestOptions(payment.stripe_account_id);
  if (payment.stripe_checkout_session_id) {
    const existing = await stripe.checkout.sessions.retrieve(
      payment.stripe_checkout_session_id,
      {},
      accountOptions,
    );
    if (sessionIsPaid(existing)) {
      await markPaid(payment, existing);
      throw new Error("This order has already been paid.");
    }
    if (existing.status === "open" && existing.client_secret) return existing.client_secret;
  }
  const label = `Order ${order.order_number} at ${restaurant.name}`.slice(0, 200);
  // Stripe needs at least 30 minutes; the form never outlives the link by more than that.
  const expiresAt = Math.floor(
    Math.max(new Date(payment.expires_at).getTime(), Date.now() + 31 * 60 * 1000) / 1000,
  );
  const baseSessionParams: Stripe.Checkout.SessionCreateParams = {
    mode: "payment",
    ui_mode: "embedded_page",
    redirect_on_completion: "if_required",
    return_url: paymentLinkUrl(env, token),
    expires_at: expiresAt,
    // The amount is the total saved when the order was confirmed, never today's menu prices.
    // Restaurant prices already include GST: Stripe works the tax out of the total, it never adds to it.
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "aud",
          unit_amount: payment.amount_cents,
          tax_behavior: "inclusive",
          product_data: { name: label, tax_code: "txcd_40060003" },
        },
      },
    ],
    payment_intent_data: {
      description: label,
      // Connected accounts with Stripe-owned negative-balance liability use direct charges (scoped
      // via `{ stripeAccount }`) instead of destination charges (`transfer_data` / `on_behalf_of`).
      ...(payment.stripe_account_id && payment.fee_cents > 0
        ? { application_fee_amount: payment.fee_cents }
        : {}),
      metadata: { order_id: payment.order_id, restaurant_id: payment.restaurant_id },
    },
    metadata: {
      order_payment_id: payment.id,
      order_id: payment.order_id,
      restaurant_id: payment.restaurant_id,
    },
  };

  // The time bucket lets a retry after a refusal go through, while a double tap opens one form.
  const idempotencyBase = `order-pay-${payment.id}-${Math.floor(Date.now() / 60_000)}`;
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create(
      { ...baseSessionParams, automatic_tax: { enabled: true } },
      { idempotencyKey: idempotencyBase, ...accountOptions },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (
      !/head office address|automatic tax|automatic_tax|tax settings|tax registration/i.test(
        message,
      )
    ) {
      throw error;
    }
    session = await stripe.checkout.sessions.create(baseSessionParams, {
      idempotencyKey: `${idempotencyBase}-no-tax`,
      ...accountOptions,
    });
  }
  if (!session.client_secret) throw new Error("Stripe did not open the payment form.");
  await supabaseAdmin
    .from("order_payments")
    .update({ stripe_checkout_session_id: session.id })
    .eq("id", payment.id)
    .eq("status", "open");
  return session.client_secret;
}

/**
 * Stripe events about guest order payments. Returns true when the event belonged to an order,
 * so subscription billing does not also act on it.
 */
export async function handleOrderPaymentEvent(
  event: VerifiedStripeEvent,
  env: StripeEnv,
): Promise<boolean> {
  const object = event.data.object;
  if (event.type.startsWith("checkout.session.")) {
    const paymentId = object?.metadata?.order_payment_id;
    if (typeof paymentId !== "string") return false;
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      if (!sessionIsPaid(object)) return true;
      const { data: payment } = await supabaseAdmin
        .from("order_payments")
        .select("id, order_id, restaurant_id, amount_cents")
        .eq("id", paymentId)
        .eq("environment", env)
        .maybeSingle();
      if (payment) await markPaid(payment, object);
    }
    return true;
  }
  if (event.type === "charge.refunded") {
    const intent = typeof object?.payment_intent === "string" ? object.payment_intent : null;
    if (!intent) return false;
    const { data: payment } = await supabaseAdmin
      .from("order_payments")
      .select("id, order_id, restaurant_id, amount_cents")
      .eq("stripe_payment_intent_id", intent)
      .eq("environment", env)
      .maybeSingle();
    if (!payment) return false;
    // A part refund leaves the order paid; only a full refund changes its status.
    if (object.refunded === true) {
      await supabaseAdmin
        .from("order_payments")
        .update({ status: "refunded" })
        .eq("id", payment.id);
      await supabaseAdmin
        .from("orders")
        .update({ payment_status: "refunded" })
        .eq("id", payment.order_id);
      const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
      await emitGhlEvent(payment.restaurant_id, "order.refunded", {
        order_id: payment.order_id,
        payment_id: payment.id,
        amount_cents: payment.amount_cents,
      });
    }
    return true;
  }
  return false;
}
