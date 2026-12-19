import { describe, expect, it } from "vitest";
import { buildOrderConfirmationText, buildPaymentConfirmationText, ORDER_TEXT_MAX_LENGTH, toAuMobile } from "./order-text";

const base = {
  restaurantName: "Pizza Bros",
  restaurantPhone: "(03) 9123 4567",
  orderNumber: "A-1042",
  customerName: "Jay King",
  orderType: "pickup" as const,
  totalCents: 4550,
  requestedAt: null,
  timezone: "Australia/Melbourne",
  readyMinutes: 20,
  items: [
    { name: "Margherita", quantity: 2, options: ["Large"] },
    { name: "Garlic bread", quantity: 1, options: [] },
  ],
};

describe("order confirmation text", () => {
  it("adds the payment link when there is one and still allows paying on pickup", () => {
    const text = buildOrderConfirmationText({ ...base, paymentUrl: "https://example.com/pay/abc" });
    expect(text).toContain("Total $45.50\nPay online to confirm: https://example.com/pay/abc");
    expect(text).not.toContain("Or pay on");
    expect(buildOrderConfirmationText(base)).toContain("Total $45.50 (pay on pickup)");
    expect(buildOrderConfirmationText(base)).not.toContain("Pay online");
  });

  it("includes the restaurant, order number, items, total, time and phone", () => {
    const text = buildOrderConfirmationText(base);
    expect(text).toContain("Pizza Bros: thanks Jay, order A-1042 is confirmed.");
    expect(text).toContain("2x Margherita (Large)");
    expect(text).toContain("1x Garlic bread");
    expect(text).toContain("Total $45.50");
    expect(text).toContain("Pickup in about 20 min");
    expect(text).toContain("Questions? Call (03) 9123 4567");
  });

  it("shortens long orders but keeps the total", () => {
    const items = Array.from({ length: 60 }, (_, index) => ({ name: `Very long menu item name number ${index}`, quantity: 1, options: ["Extra cheese"] }));
    const text = buildOrderConfirmationText({ ...base, items });
    expect(text.length).toBeLessThanOrEqual(ORDER_TEXT_MAX_LENGTH);
    expect(text).toMatch(/\+ \d+ more items/);
    expect(text).toContain("Total $45.50");
  });

  it("confirms an online payment with the amount, order number and nothing left to pay", () => {
    const text = buildPaymentConfirmationText({ restaurantName: "Pizza Bros", restaurantPhone: "(03) 9123 4567", orderNumber: "A-1042", customerName: "Jay King", orderType: "pickup", amountCents: 4550 });
    expect(text).toBe("Pizza Bros: payment received, thanks Jay.\n$45.50 paid online for order A-1042. Nothing more to pay on pickup.\nQuestions? Call (03) 9123 4567");
    expect(text).not.toContain("http");
  });

  it("only accepts Australian mobile numbers", () => {
    expect(toAuMobile("0412 345 678")).toBe("+61412345678");
    expect(toAuMobile("+61 412 345 678")).toBe("+61412345678");
    expect(toAuMobile("(03) 9123 4567")).toBeNull();
    expect(toAuMobile("+1 815 916 4810")).toBeNull();
  });
});
