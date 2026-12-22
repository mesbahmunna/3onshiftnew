import { buildOrderConfirmationText, buildPaymentConfirmationText } from "@/lib/order-text";
import { createOrderPaymentLink, markPaymentLinkSent } from "@/lib/order-payments.server";
import { formatAuNumber, normaliseAuNumber } from "@/lib/phone-rules";

export type GhlOutboundEventType =
  | "order.created"
  | "order.status_changed"
  | "order.paid"
  | "order.refunded"
  | "reservation.created"
  | "reservation.status_changed"
  | "ghl.test";

export type GhlOrderWebhookItem = {
  name: string;
  quantity: number;
  options: Array<{ name: string } | string>;
};

function formatRestaurantPhone(rawPhone: string): string {
  const contact = normaliseAuNumber(rawPhone);
  return contact ? formatAuNumber(contact) : rawPhone;
}

export function buildGhlOrderSmsMessage(input: {
  restaurantName: string;
  restaurantPhone: string;
  orderNumber: string;
  customerName: string;
  orderType: "pickup" | "delivery";
  totalCents: number;
  requestedAt: string | null;
  timezone: string;
  readyMinutes: number;
  items: GhlOrderWebhookItem[];
  paymentUrl?: string | null;
}): string {
  return buildOrderConfirmationText({
    restaurantName: input.restaurantName,
    restaurantPhone: formatRestaurantPhone(input.restaurantPhone),
    orderNumber: input.orderNumber,
    customerName: input.customerName,
    orderType: input.orderType,
    totalCents: input.totalCents,
    requestedAt: input.requestedAt,
    timezone: input.timezone,
    readyMinutes: input.readyMinutes,
    items: input.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      options: item.options
        .map((opt) => (typeof opt === "string" ? opt : opt.name))
        .filter(Boolean),
    })),
    ...(input.paymentUrl ? { paymentUrl: input.paymentUrl } : {}),
  });
}

export function buildGhlPaymentSmsMessage(input: {
  restaurantName: string;
  restaurantPhone: string;
  orderNumber: string;
  customerName: string;
  orderType: "pickup" | "delivery";
  amountCents: number;
}): string {
  return buildPaymentConfirmationText({
    restaurantName: input.restaurantName,
    restaurantPhone: formatRestaurantPhone(input.restaurantPhone),
    orderNumber: input.orderNumber,
    customerName: input.customerName,
    orderType: input.orderType,
    amountCents: input.amountCents,
  });
}

export function isValidGhlWebhookUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function signGhlWebhookPayload(
  secret: string,
  timestampSeconds: number,
  body: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestampSeconds}.${body}`),
  );
  const hex = Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
  return `t=${timestampSeconds},v1=${hex}`;
}

/**
 * Sends a signed JSON webhook to the restaurant's GHL sub-account workflow URL.
 * Never throws so primary orders, bookings, or Stripe webhooks are never disrupted.
 */
export async function emitGhlEvent(
  restaurantId: string,
  event: GhlOutboundEventType,
  data: Record<string, unknown>,
): Promise<{ delivered: boolean; skipped?: boolean; error?: string }> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cfg } = await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .select("enabled, outbound_webhook_url, outbound_webhook_secret")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!cfg || !cfg.enabled || !isValidGhlWebhookUrl(cfg.outbound_webhook_url)) {
      return { delivered: false, skipped: true };
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({
      event,
      restaurant_id: restaurantId,
      occurred_at: new Date().toISOString(),
      data,
    });
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-3onShift-Event": event,
    };
    if (cfg.outbound_webhook_secret.trim()) {
      headers["X-3onShift-Signature"] = await signGhlWebhookPayload(
        cfg.outbound_webhook_secret.trim(),
        timestamp,
        body,
      );
    }

    const response = await fetch(cfg.outbound_webhook_url.trim(), {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      const errText = `HTTP ${response.status}: ${(await response.text().catch(() => "")).slice(0, 200)}`;
      await supabaseAdmin
        .from("restaurant_ghl_integrations")
        .update({ last_outbound_at: new Date().toISOString(), last_outbound_error: errText })
        .eq("restaurant_id", restaurantId);
      return { delivered: false, error: errText };
    }

    await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .update({ last_outbound_at: new Date().toISOString(), last_outbound_error: null })
      .eq("restaurant_id", restaurantId);
    return { delivered: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook delivery failed";
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin
        .from("restaurant_ghl_integrations")
        .update({
          last_outbound_at: new Date().toISOString(),
          last_outbound_error: message.slice(0, 300),
        })
        .eq("restaurant_id", restaurantId);
    } catch {
      // Ignore secondary logging error
    }
    console.error("GHL outbound webhook failed:", event, message);
    return { delivered: false, error: message };
  }
}

/**
 * Ensures an order has a Stripe /pay/<token> link when GHL handles customer SMS,
 * formats a ready-to-send confirmation `sms_text`, and pushes `order.created` to GHL.
 */
export async function dispatchOrderCreatedToGhl(input: {
  restaurant: {
    id: string;
    name: string;
    phone: string;
    timezone: string;
    pickup_preparation_minutes: number;
    delivery_eta_minutes: number;
  };
  order: {
    id: string;
    order_number: string;
    order_type: "pickup" | "delivery";
    status: string;
    payment_status: string;
    customer_name: string;
    customer_phone: string;
    total_cents: number;
    requested_at: string | null;
  };
  items: GhlOrderWebhookItem[];
  channel?: string;
  payment?: { url: string; expiresAt: string } | null;
  ensurePaymentLinkIfNotSentByTwilio?: boolean;
  forcePaymentLink?: boolean;
}): Promise<{ payment: { url: string; expiresAt: string } | null; smsText: string }> {
  let payment = input.payment ?? null;

  if (!payment && (input.forcePaymentLink || input.ensurePaymentLinkIfNotSentByTwilio)) {
    let shouldCreate = Boolean(input.forcePaymentLink);
    if (!shouldCreate && input.ensurePaymentLinkIfNotSentByTwilio) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: cfg } = await supabaseAdmin
          .from("restaurant_ghl_integrations")
          .select("enabled, outbound_webhook_url")
          .eq("restaurant_id", input.restaurant.id)
          .maybeSingle();
        shouldCreate = Boolean(cfg?.enabled && isValidGhlWebhookUrl(cfg.outbound_webhook_url));
      } catch {
        shouldCreate = false;
      }
    }

    if (shouldCreate) {
      payment = await createOrderPaymentLink({
        id: input.order.id,
        restaurant_id: input.restaurant.id,
        total_cents: input.order.total_cents,
      });
      if (payment) {
        await markPaymentLinkSent(input.order.id, payment.expiresAt);
      }
    }
  }

  const smsText = buildGhlOrderSmsMessage({
    restaurantName: input.restaurant.name,
    restaurantPhone: input.restaurant.phone,
    orderNumber: input.order.order_number,
    customerName: input.order.customer_name,
    orderType: input.order.order_type,
    totalCents: input.order.total_cents,
    requestedAt: input.order.requested_at,
    timezone: input.restaurant.timezone,
    readyMinutes:
      input.order.order_type === "delivery"
        ? input.restaurant.delivery_eta_minutes
        : input.restaurant.pickup_preparation_minutes,
    items: input.items,
    paymentUrl: payment?.url ?? null,
  });

  const payload = buildGhlOrderCreatedPayload({
    order: input.order,
    items: input.items,
    channel: input.channel,
    payment,
    smsText,
  });

  await emitGhlEvent(input.restaurant.id, "order.created", payload);

  return { payment, smsText };
}

/** Builds the `order.created` webhook `data` payload with E.164 AU phone normalization for GHL SMS. */
export function buildGhlOrderCreatedPayload(input: {
  order: {
    id: string;
    order_number: string;
    order_type: "pickup" | "delivery";
    status: string;
    payment_status: string;
    customer_name: string;
    customer_phone: string;
    total_cents: number;
    requested_at: string | null;
  };
  items: GhlOrderWebhookItem[];
  channel?: string | undefined;
  payment: { url: string; expiresAt: string } | null;
  smsText: string;
}): Record<string, unknown> {
  const normalizedPhone =
    normaliseAuNumber(input.order.customer_phone) ?? input.order.customer_phone;
  return {
    order_id: input.order.id,
    order_number: input.order.order_number,
    order_type: input.order.order_type,
    ...(input.channel ? { channel: input.channel } : {}),
    status: input.order.status,
    payment_status: input.payment ? "link_sent" : input.order.payment_status,
    payment_url: input.payment?.url ?? null,
    payment_expires_at: input.payment?.expiresAt ?? null,
    sms_text: input.smsText,
    customer_name: input.order.customer_name,
    customer_phone: normalizedPhone,
    customer_phone_raw: input.order.customer_phone,
    total_cents: input.order.total_cents,
    total_aud: `$${(input.order.total_cents / 100).toFixed(2)}`,
    requested_at: input.order.requested_at,
    items: input.items,
  };
}

/** Builds the `order.paid` webhook `data` payload with E.164 AU phone normalization and payment SMS copy. */
export function buildGhlOrderPaidPayload(input: {
  order: {
    id: string;
    order_number: string;
    order_type: "pickup" | "delivery";
    customer_name: string;
    customer_phone: string;
  };
  paymentId: string;
  amountCents: number;
  paidAt: string;
  smsText: string;
}): Record<string, unknown> {
  const normalizedPhone =
    normaliseAuNumber(input.order.customer_phone) ?? input.order.customer_phone;
  return {
    order_id: input.order.id,
    order_number: input.order.order_number,
    order_type: input.order.order_type,
    payment_id: input.paymentId,
    payment_status: "paid",
    amount_cents: input.amountCents,
    amount_aud: `$${(input.amountCents / 100).toFixed(2)}`,
    paid_at: input.paidAt,
    customer_name: input.order.customer_name,
    customer_phone: normalizedPhone,
    customer_phone_raw: input.order.customer_phone,
    sms_text: input.smsText,
  };
}

/** Loads order & restaurant context and pushes `order.paid` with customer phone and confirmation `sms_text`. */
export async function dispatchOrderPaidToGhl(input: {
  restaurantId: string;
  orderId: string;
  paymentId: string;
  amountCents: number;
  paidAt: string;
}): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: order }, { data: restaurant }] = await Promise.all([
      supabaseAdmin
        .from("orders")
        .select("id, order_number, order_type, customer_name, customer_phone, source")
        .eq("id", input.orderId)
        .maybeSingle(),
      supabaseAdmin
        .from("restaurants")
        .select("name, phone")
        .eq("id", input.restaurantId)
        .maybeSingle(),
    ]);

    if (!order || order.source === "test") return;

    const smsText = buildGhlPaymentSmsMessage({
      restaurantName: restaurant?.name || "Restaurant",
      restaurantPhone: restaurant?.phone || "",
      orderNumber: order.order_number,
      customerName: order.customer_name,
      orderType: order.order_type,
      amountCents: input.amountCents,
    });

    await emitGhlEvent(
      input.restaurantId,
      "order.paid",
      buildGhlOrderPaidPayload({
        order,
        paymentId: input.paymentId,
        amountCents: input.amountCents,
        paidAt: input.paidAt,
        smsText,
      }),
    );
  } catch (error) {
    console.error(
      "GHL order.paid dispatch failed:",
      error instanceof Error ? error.message : error,
    );
  }
}
