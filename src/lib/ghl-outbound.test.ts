import { describe, expect, it } from "vitest";
import { buildGhlOrderSmsMessage } from "./ghl-outbound.server";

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
});
