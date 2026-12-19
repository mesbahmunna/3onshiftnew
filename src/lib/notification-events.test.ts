import { describe, expect, it } from "vitest";
import { ADMIN_BILLING_EVENTS, channelsFor, eventsForRole, NOTIFICATION_EVENTS } from "./notification-events";

describe("notification choices", () => {
  it("sends money, number and team events to owners only", () => {
    const staff = eventsForRole("staff").map((event) => event.key);
    expect(staff).toContain("order.new");
    expect(staff).toContain("reservation.request");
    expect(staff).not.toContain("payout.verified");
    expect(staff).not.toContain("payout.needs_action");
    expect(staff).not.toContain("team.changed");
    expect(eventsForRole("owner")).toHaveLength(NOTIFICATION_EVENTS.length);
  });

  it("keeps technical sync failures out of owner notifications while preserving admin list", () => {
    const ownerKeys = NOTIFICATION_EVENTS.map((e) => e.key);
    expect(ownerKeys).not.toContain("subscription.sync_failed");
    expect(ownerKeys).not.toContain("subscription.started");
    expect(ADMIN_BILLING_EVENTS.map((e) => e.key)).toContain("subscription.sync_failed");
  });

  it("uses the recommended setting until the person chooses", () => {
    expect(channelsFor("order.new", [])).toEqual({ in_app: true, email: true, sound: true });
    expect(channelsFor("reservation.request", []).email).toBe(true);
    expect(channelsFor("call.callback", []).email).toBe(true);
  });

  it("keeps a person's own choice over the recommended one", () => {
    const saved = [{ event_key: "order.new", in_app: false, email: true, sound: false }];
    expect(channelsFor("order.new", saved)).toEqual({ in_app: false, email: true, sound: false });
    expect(channelsFor("order.cancelled", saved).in_app).toBe(true);
  });
});
