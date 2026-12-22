import { describe, expect, it } from "vitest";
import { buildGhlOrderCreatedPayload, buildGhlOrderSmsMessage } from "./ghl-outbound.server";

describe("buildGhlOrderSmsMessage", () => {
  it("formats ready-to-send GHL SMS copy with order items and payment link", () => {
    const sms = buildGhlOrderSmsMessage({
      restaurantName: "ABC",
      restaurantPhone: "0391234567",
      orderNumber: "DL-ABC123",
      customerName: "Sam",
      orderType: "pickup",
      totalCents: 1500,
      requestedAt: null,
      timezone: "Australia/Melbourne",
      readyMinutes: 20,
      items: [{ name: "Chicken Pizza", quantity: 1, options: [{ name: "Large" }] }],
      paymentUrl: "https://3onshiftnew.vercel.app/pay/tok_123",
    });

    expect(sms).toContain("ABC: thanks Sam, order DL-ABC123 is confirmed.");
    expect(sms).toContain("1x Chicken Pizza (Large)");
    expect(sms).toContain("Total $15.00");
    expect(sms).toContain("Pay online to confirm: https://3onshiftnew.vercel.app/pay/tok_123");
    expect(sms).toContain("Pickup in about 20 min");
  });

  it("normalizes Australian mobile numbers to E.164 in the order.created payload", () => {
    const payload = buildGhlOrderCreatedPayload({
      order: {
        id: "ord_1",
        order_number: "DL-8DE805",
        order_type: "pickup",
        status: "new",
        payment_status: "unpaid",
        customer_name: "Mesbah Munna",
        customer_phone: "0479 134 385",
        total_cents: 12000,
        requested_at: null,
      },
      items: [{ name: "Cheese Pasta", quantity: 1, options: [] }],
      channel: "web_chat",
      payment: {
        url: "https://3onshiftnew.vercel.app/pay/tok_abc",
        expiresAt: "2026-12-23T00:00:00Z",
      },
      smsText: "Test SMS",
    });

    expect(payload["customer_phone"]).toBe("+61479134385");
    expect(payload["customer_phone_raw"]).toBe("0479 134 385");
    expect(payload["channel"]).toBe("web_chat");
    expect(payload["payment_status"]).toBe("link_sent");
  });
});
