import { describe, expect, it } from "vitest";
import {
  cardFeeCents,
  paymentBadge,
  paymentLinkUrl,
  payPageState,
  sessionIsPaid,
  PAYMENT_TOKEN_PATTERN,
} from "./order-payment-rules";

const now = new Date("2026-12-09T08:00:00Z");

describe("order payment rules", () => {
  it("marks an order paid only when Stripe reports the payment complete and paid", () => {
    expect(sessionIsPaid({ status: "complete", payment_status: "paid" })).toBe(true);
    expect(sessionIsPaid({ status: "complete", payment_status: "unpaid" })).toBe(false);
    expect(sessionIsPaid({ status: "open", payment_status: "unpaid" })).toBe(false);
    expect(sessionIsPaid({ status: "expired", payment_status: "unpaid" })).toBe(false);
  });

  it("shows the payment status the team should act on", () => {
    expect(
      paymentBadge({ payment_status: "unpaid", payment_link_expires_at: null }, now).label,
    ).toBe("Unpaid");
    expect(
      paymentBadge(
        { payment_status: "link_sent", payment_link_expires_at: "2026-12-09T09:00:00Z" },
        now,
      ).label,
    ).toBe("Payment link sent");
    expect(
      paymentBadge(
        { payment_status: "link_sent", payment_link_expires_at: "2026-12-09T07:00:00Z" },
        now,
      ).label,
    ).toBe("Link expired");
    expect(
      paymentBadge({ payment_status: "paid", payment_link_expires_at: "2026-12-09T07:00:00Z" }, now)
        .label,
    ).toBe("Paid online");
    expect(
      paymentBadge({ payment_status: "refunded", payment_link_expires_at: null }, now).label,
    ).toBe("Refunded");
  });

  it("refuses payment for a cancelled order or an expired link, and never asks twice", () => {
    const open = {
      paymentStatus: "link_sent",
      orderStatus: "new",
      expiresAt: "2026-12-09T09:00:00Z",
    };
    expect(payPageState(open, now)).toBe("open");
    expect(payPageState({ ...open, orderStatus: "cancelled" }, now)).toBe("cancelled");
    expect(payPageState({ ...open, expiresAt: "2026-12-09T08:00:00Z" }, now)).toBe("expired");
    expect(
      payPageState({ ...open, paymentStatus: "paid", expiresAt: "2026-12-09T07:00:00Z" }, now),
    ).toBe("paid");
  });

  it("keeps nothing back from the restaurant now that 3onShift covers the card fee", () => {
    expect(cardFeeCents(4550, "restaurant")).toBe(107);
    expect(cardFeeCents(4550, "dineline")).toBe(0);
    expect(cardFeeCents(4550)).toBe(0);
  });

  it("builds a short link for the right site", () => {
    expect(paymentLinkUrl("live", "abcdefghijklmnopqrstuv")).toBe(
      "https://3onshiftnew.vercel.app/pay/abcdefghijklmnopqrstuv",
    );
    expect(PAYMENT_TOKEN_PATTERN.test("abcdefghijklmnopqrstuv")).toBe(true);
    expect(PAYMENT_TOKEN_PATTERN.test("../admin")).toBe(false);
  });
});
