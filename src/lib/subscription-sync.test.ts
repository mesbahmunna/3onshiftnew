import { describe, expect, it } from "vitest";
import { invoiceSubscriptionId, isStaleEvent, mapStripeSubscription } from "./subscription-sync";

const RESTAURANT = "11111111-2222-3333-4444-555555555555";

describe("mapStripeSubscription", () => {
  it("takes the plan from the price lookup key and periods from the item", () => {
    const mapped = mapStripeSubscription({
      id: "sub_1",
      status: "active",
      customer: "cus_1",
      metadata: { restaurant_id: RESTAURANT },
      cancel_at_period_end: true,
      latest_invoice: { id: "in_1" },
      items: {
        data: [{
          current_period_start: 1_800_000_000,
          current_period_end: 1_802_592_000,
          price: { id: "price_x", lookup_key: "dineline_growth_monthly_aud" },
        }],
      },
    });
    expect(mapped.restaurantId).toBe(RESTAURANT);
    expect(mapped.planKey).toBe("growth");
    expect(mapped.priceLookupKey).toBe("dineline_growth_monthly_aud");
    expect(mapped.row.status).toBe("active");
    expect(mapped.row.cancel_at_period_end).toBe(true);
    expect(mapped.row.latest_invoice_id).toBe("in_1");
    expect(mapped.row.current_period_end).toBe(new Date(1_802_592_000 * 1000).toISOString());
  });

  it("never marks an unknown status as paid and rejects a malformed restaurant id", () => {
    const mapped = mapStripeSubscription({ id: "sub_2", status: "something_new", metadata: { restaurant_id: "abc" } });
    expect(mapped.row.status).toBe("incomplete");
    expect(mapped.restaurantId).toBeNull();
    expect(mapped.planKey).toBeNull();
  });

  it("treats a deleted subscription as cancelled", () => {
    expect(mapStripeSubscription({ id: "sub_3", status: "active" }, { forceCanceled: true }).row.status).toBe("canceled");
  });
});

describe("isStaleEvent", () => {
  it("skips an event older than the saved state and keeps a newer one", () => {
    const saved = new Date(1_800_000_100 * 1000).toISOString();
    expect(isStaleEvent(1_800_000_000, saved)).toBe(true);
    expect(isStaleEvent(1_800_000_200, saved)).toBe(false);
    expect(isStaleEvent(1_800_000_000, null)).toBe(false);
  });
});

describe("invoiceSubscriptionId", () => {
  it("reads the nested and the legacy location", () => {
    expect(invoiceSubscriptionId({ parent: { subscription_details: { subscription: "sub_a" } } })).toBe("sub_a");
    expect(invoiceSubscriptionId({ subscription: "sub_b" })).toBe("sub_b");
    expect(invoiceSubscriptionId({})).toBeNull();
  });
});

import { billingAlertsForTransition } from "./subscription-sync";

describe("billingAlertsForTransition", () => {
  const live = { status: "active", planKey: "starter" as const, cancelAtPeriodEnd: false };
  const keys = (prev: Parameters<typeof billingAlertsForTransition>[0], next: Parameters<typeof billingAlertsForTransition>[1]) =>
    billingAlertsForTransition(prev, next, "Fiori").map((a) => `${a.eventKey}:${a.title}`);

  it("reports a first payment as started and an unchanged refresh as nothing", () => {
    expect(keys(null, live)).toEqual(["subscription.started:Starter subscription started"]);
    expect(keys({ ...live, status: "incomplete" }, live)).toHaveLength(1);
    expect(keys(live, live)).toEqual([]);
  });

  it("keeps a scheduled cancellation apart from an ended subscription", () => {
    expect(keys(live, { ...live, cancelAtPeriodEnd: true })).toEqual(["subscription.cancellation:Cancellation scheduled"]);
    expect(keys({ ...live, cancelAtPeriodEnd: true }, live)).toEqual(["subscription.cancellation:Cancellation undone"]);
    expect(keys({ ...live, cancelAtPeriodEnd: true }, { ...live, status: "canceled" })).toEqual(["subscription.ended:Subscription ended"]);
  });

  it("reports a failed renewal as a payment problem, then its recovery", () => {
    expect(keys(live, { ...live, status: "past_due" })).toEqual(["subscription.payment_issue:Subscription payment failed"]);
    expect(keys({ ...live, status: "past_due" }, live)).toEqual(["subscription.payment_issue:Subscription payment recovered"]);
  });

  it("tells an upgrade from a downgrade", () => {
    expect(keys(live, { ...live, planKey: "complete" })).toEqual(["subscription.upgraded:Upgraded to Complete"]);
    expect(keys({ ...live, planKey: "complete" }, live)).toEqual(["subscription.downgrade:Now on the Starter plan"]);
  });
});
