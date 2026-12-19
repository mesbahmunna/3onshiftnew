import { buildOrderConfirmationText, buildPaymentConfirmationText, ORDER_TEXT_DAILY_LIMIT, toAuMobile } from "@/lib/order-text";
import { formatAuNumber, normaliseAuNumber } from "@/lib/phone-rules";
import { PhoneProviderError, sendSms } from "@/lib/twilio.server";

type Outcome = { status: "sent" | "failed" | "not_sent"; detail: string };

/**
 * Texts the customer their confirmed order from the restaurant's own assigned number.
 * Never throws: an order must stay saved even when the text cannot be sent.
 */
export async function sendOrderConfirmationText(orderId: string): Promise<Outcome> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("id, restaurant_id, order_number, order_type, customer_name, customer_phone, total_cents, requested_at, source")
      .eq("id", orderId)
      .maybeSingle();
    if (!order) return { status: "not_sent", detail: "Order not found" };
    const { data: restaurant } = await supabaseAdmin
      .from("restaurants")
      .select("name, phone, phone_number, timezone, pickup_preparation_minutes, delivery_eta_minutes, sms_order_confirmation_enabled")
      .eq("id", order.restaurant_id)
      .single();
    if (!restaurant || order.source === "test" || !restaurant.sms_order_confirmation_enabled) return { status: "not_sent", detail: "Confirmation texts are off" };

    // Claim the one confirmation text for this order before sending, so a retry can never send twice.
    const { data: claim, error: claimError } = await supabaseAdmin
      .from("sms_messages")
      .insert({ restaurant_id: order.restaurant_id, order_id: order.id, kind: "order_confirmation" })
      .select("id")
      .single();
    if (claimError || !claim) return { status: "not_sent", detail: "Already handled" };
    const finish = async (outcome: Outcome, extra: { to_number?: string; from_number?: string; body?: string; provider_sid?: string } = {}) => {
      await supabaseAdmin.from("sms_messages").update({ status: outcome.status, detail: outcome.detail, ...extra }).eq("id", claim.id);
      return outcome;
    };

    const to = toAuMobile(order.customer_phone);
    if (!to) return finish({ status: "not_sent", detail: "The customer's number is not an Australian mobile" }, { to_number: order.customer_phone });
    if (!restaurant.phone_number) return finish({ status: "not_sent", detail: "This restaurant has no assigned number to send from" }, { to_number: to });
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from("sms_messages")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", order.restaurant_id)
      .eq("status", "sent")
      .gte("created_at", since);
    if ((count ?? 0) >= ORDER_TEXT_DAILY_LIMIT) return finish({ status: "not_sent", detail: "Daily text limit reached" }, { to_number: to, from_number: restaurant.phone_number });

    const { data: items } = await supabaseAdmin.from("order_items").select("name, quantity, options").eq("order_id", order.id).order("created_at");
    const { createOrderPaymentLink, discardPaymentLink, markPaymentLinkSent } = await import("@/lib/order-payments.server");
    const payment = await createOrderPaymentLink(order);
    const contact = normaliseAuNumber(restaurant.phone);
    const body = buildOrderConfirmationText({
      restaurantName: restaurant.name,
      restaurantPhone: contact ? formatAuNumber(contact) : restaurant.phone,
      orderNumber: order.order_number,
      customerName: order.customer_name,
      orderType: order.order_type,
      totalCents: order.total_cents,
      requestedAt: order.requested_at,
      ...(payment ? { paymentUrl: payment.url } : {}),
      timezone: restaurant.timezone,
      readyMinutes: order.order_type === "delivery" ? restaurant.delivery_eta_minutes : restaurant.pickup_preparation_minutes,
      items: (items ?? []).map((item) => ({
        name: item.name,
        quantity: item.quantity,
        options: Array.isArray(item.options) ? item.options.flatMap((option) => (option && typeof option === "object" && !Array.isArray(option) && typeof option["name"] === "string" ? [option["name"]] : [])) : [],
      })),
    });
    const sent = { to_number: to, from_number: restaurant.phone_number, body };
    try {
      const message = await sendSms({ from: restaurant.phone_number, to, body });
      if (payment) await markPaymentLinkSent(order.id, payment.expiresAt);
      return finish({ status: "sent", detail: payment ? "Payment link included" : "" }, { ...sent, provider_sid: message.sid });
    } catch (error) {
      if (payment) await discardPaymentLink(order.id);
      const stopped = error instanceof PhoneProviderError && error.body.includes("21610");
      return finish({ status: "failed", detail: stopped ? "The customer has opted out of texts from this number" : "The phone provider could not send this text" }, sent);
    }
  } catch (error) {
    console.error("Order confirmation text failed", error instanceof Error ? error.message : error);
    return { status: "failed", detail: "The text could not be sent" };
  }
}

/**
 * Texts the customer once Stripe confirms their online payment, from the restaurant's own assigned number.
 * Claimed once per order, so the webhook and the pay page cannot both send it. Never throws.
 */
export async function sendPaymentConfirmationText(orderId: string, amountCents: number): Promise<Outcome> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("id, restaurant_id, order_number, order_type, customer_name, customer_phone, source")
      .eq("id", orderId)
      .maybeSingle();
    if (!order) return { status: "not_sent", detail: "Order not found" };
    const { data: restaurant } = await supabaseAdmin
      .from("restaurants")
      .select("name, phone, phone_number, sms_order_confirmation_enabled")
      .eq("id", order.restaurant_id)
      .single();
    if (!restaurant || order.source === "test" || !restaurant.sms_order_confirmation_enabled) return { status: "not_sent", detail: "Confirmation texts are off" };

    const { data: claim, error: claimError } = await supabaseAdmin
      .from("sms_messages")
      .insert({ restaurant_id: order.restaurant_id, order_id: order.id, kind: "payment_confirmation" })
      .select("id")
      .single();
    if (claimError || !claim) return { status: "not_sent", detail: "Already handled" };
    const finish = async (outcome: Outcome, extra: { to_number?: string; from_number?: string; body?: string; provider_sid?: string } = {}) => {
      await supabaseAdmin.from("sms_messages").update({ status: outcome.status, detail: outcome.detail, ...extra }).eq("id", claim.id);
      return outcome;
    };

    const to = toAuMobile(order.customer_phone);
    if (!to) return finish({ status: "not_sent", detail: "The customer's number is not an Australian mobile" }, { to_number: order.customer_phone });
    if (!restaurant.phone_number) return finish({ status: "not_sent", detail: "This restaurant has no assigned number to send from" }, { to_number: to });
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from("sms_messages")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", order.restaurant_id)
      .eq("status", "sent")
      .gte("created_at", since);
    if ((count ?? 0) >= ORDER_TEXT_DAILY_LIMIT) return finish({ status: "not_sent", detail: "Daily text limit reached" }, { to_number: to, from_number: restaurant.phone_number });

    const contact = normaliseAuNumber(restaurant.phone);
    const body = buildPaymentConfirmationText({
      restaurantName: restaurant.name,
      restaurantPhone: contact ? formatAuNumber(contact) : restaurant.phone,
      orderNumber: order.order_number,
      customerName: order.customer_name,
      orderType: order.order_type,
      amountCents,
    });
    const sent = { to_number: to, from_number: restaurant.phone_number, body };
    try {
      const message = await sendSms({ from: restaurant.phone_number, to, body });
      return finish({ status: "sent", detail: "Payment received" }, { ...sent, provider_sid: message.sid });
    } catch (error) {
      const stopped = error instanceof PhoneProviderError && error.body.includes("21610");
      return finish({ status: "failed", detail: stopped ? "The customer has opted out of texts from this number" : "The phone provider could not send this text" }, sent);
    }
  } catch (error) {
    console.error("Payment confirmation text failed", error instanceof Error ? error.message : error);
    return { status: "failed", detail: "The text could not be sent" };
  }
}
