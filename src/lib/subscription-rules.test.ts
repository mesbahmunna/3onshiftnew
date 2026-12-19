import { describe, expect, it } from "vitest";
import {
  SUBSCRIPTION_PLANS,
  classifyPlanChange,
  computeCouponDiscountCents,
  computeMrrSummary,
  evaluatePackageAccess,
  evaluateServiceAccess,
  extractSubscriptionPeriodBounds,
  getPlanById,
  isCouponApplicable,
  normaliseCouponCode,
  parsePlanId,
  planFromLookupKey,
  preGstCents,
  resolvePlansWithPrices,
  subscriptionDisplayStatus,
  upgradePromptForService,
  validateCouponInput,
  validatePlanPrices,
} from "./subscription-rules";

describe("subscription plan catalogue and tax rules", () => {
  it.each([
    ["starter", 9900],
    ["growth", 12900],
    ["complete", 15900],
  ] as const)("charges %s the approved GST-inclusive monthly amount", (plan, cents) => {
    expect(getPlanById(plan).monthlyCents).toBe(cents);
    expect(getPlanById(plan).currency).toBe("aud");
    expect(getPlanById(plan).taxBehavior).toBe("inclusive");
  });

  it("defines the three GST-inclusive monthly AUD plans with stable lookup keys", () => {
    expect(SUBSCRIPTION_PLANS.map((p) => [p.id, p.monthlyCents, p.taxBehavior])).toEqual([
      ["starter", 9900, "inclusive"],
      ["growth", 12900, "inclusive"],
      ["complete", 15900, "inclusive"],
    ]);
    expect(planFromLookupKey("dineline_starter_monthly_aud")).toBe("starter");
    expect(planFromLookupKey("dineline_growth_monthly_aud")).toBe("growth");
    expect(planFromLookupKey("dineline_complete_monthly_aud")).toBe("complete");
    expect(planFromLookupKey("unknown")).toBeNull();
    expect(parsePlanId("growth")).toBe("growth");
    expect(parsePlanId("enterprise")).toBeNull();
  });

  it("extracts pre-GST contract value from GST-inclusive prices", () => {
    expect(preGstCents(9900)).toBe(9000);
    expect(preGstCents(12900)).toBe(11727);
    expect(preGstCents(15900)).toBe(14455);
    expect(getPlanById("complete").services).toContain("reservations");
  });
});

describe("plan changes and access rules", () => {
  const future = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const past = new Date(Date.now() - 86_400_000).toISOString();

  it("treats upgrades as immediate and downgrades as next billing period", () => {
    expect(classifyPlanChange("starter", "growth")).toEqual({ kind: "upgrade", timing: "immediate" });
    expect(classifyPlanChange("complete", "starter")).toEqual({
      kind: "downgrade",
      timing: "next_period",
    });
    expect(classifyPlanChange("growth", "growth")).toEqual({ kind: "same", timing: "none" });
  });

  it("keeps existing restaurants working during the transition grace period", () => {
    expect(evaluateServiceAccess(null, "reservations", { enforceSubscriptions: false })).toEqual({
      allowed: true,
      reason: "grace_no_subscription",
    });
    expect(
      evaluateServiceAccess(
        { planId: null, status: "none", currentPeriodEnd: null, cancelAtPeriodEnd: false },
        "phone_orders",
        { enforceSubscriptions: false },
      ),
    ).toEqual({ allowed: true, reason: "grace_no_subscription" });
    expect(subscriptionDisplayStatus(null).label).toBe("No paid subscription");
  });

  it("enforces tier entitlements when subscribed and allows retry/cancel grace until period end", () => {
    const starter = { planId: "starter" as const, status: "active" as const, currentPeriodEnd: future, cancelAtPeriodEnd: false };
    expect(evaluateServiceAccess(starter, "phone_orders").allowed).toBe(true);
    expect(evaluateServiceAccess(starter, "website_widget")).toEqual({
      allowed: false,
      reason: "plan_upgrade_required",
    });

    const pastDue = { planId: "growth" as const, status: "past_due" as const, currentPeriodEnd: future, cancelAtPeriodEnd: false };
    expect(evaluateServiceAccess(pastDue, "website_widget")).toEqual({
      allowed: true,
      reason: "retry_grace",
    });

    const cancelling = { planId: "complete" as const, status: "active" as const, currentPeriodEnd: future, cancelAtPeriodEnd: true };
    expect(evaluateServiceAccess(cancelling, "reservations")).toEqual({
      allowed: true,
      reason: "cancel_grace",
    });
    expect(subscriptionDisplayStatus(cancelling).canUndoCancel).toBe(true);

    const expired = { planId: "complete" as const, status: "canceled" as const, currentPeriodEnd: past, cancelAtPeriodEnd: true };
    expect(evaluateServiceAccess(expired, "phone_orders")).toEqual({
      allowed: false,
      reason: "subscription_expired",
    });
    expect(subscriptionDisplayStatus(expired).label).toBe("Subscription ended");
  });
});

describe("Stripe dahlia periods and MRR summary", () => {
  it("reads period bounds from subscription items first with top-level fallback", () => {
    expect(
      extractSubscriptionPeriodBounds({
        current_period_start: 1000,
        current_period_end: 2000,
        items: { data: [{ current_period_start: 3000, current_period_end: 4000 }] },
      }),
    ).toEqual({
      currentPeriodStart: new Date(3000 * 1000).toISOString(),
      currentPeriodEnd: new Date(4000 * 1000).toISOString(),
    });

    expect(extractSubscriptionPeriodBounds({ current_period_start: 1000, current_period_end: 2000 })).toEqual({
      currentPeriodStart: new Date(1000 * 1000).toISOString(),
      currentPeriodEnd: new Date(2000 * 1000).toISOString(),
    });
  });

  it("computes MRR excl. GST from active accounts only and tracks overdue separately", () => {
    const summary = computeMrrSummary([
      { planId: "starter", status: "active" },
      { planId: "complete", status: "active" },
      { planId: "growth", status: "past_due" },
      { planId: "growth", status: "canceled" },
    ]);
    expect(summary).toEqual({
      mrrExGstCents: 9000 + 14455,
      activeCount: 2,
      overdueCount: 1,
      byPlan: { starter: 1, growth: 0, complete: 1 },
    });
  });
});

describe("higher-tier lock prompt, admin plan pricing and coupon rules", () => {
  it("evaluates package access cleanly and preserves unassigned legacy venues", () => {
    expect(evaluatePackageAccess(null, "reservations").allowed).toBe(true);
    expect(evaluatePackageAccess("starter", "phone_orders").allowed).toBe(true);
    expect(evaluatePackageAccess("starter", "website_widget").allowed).toBe(false);
    expect(evaluatePackageAccess("starter", "reservations").allowed).toBe(false);
    expect(evaluatePackageAccess("growth", "website_widget").allowed).toBe(true);
    expect(evaluatePackageAccess("growth", "reservations").allowed).toBe(false);
    expect(evaluatePackageAccess("complete", "reservations").allowed).toBe(true);
  });

  it("explains required higher plan when a feature is locked on lower tiers", () => {
    const decision = evaluatePackageAccess("starter", "reservations");
    const prompt = upgradePromptForService(decision, "reservations");
    expect(prompt).not.toBeNull();
    expect(prompt?.requiredPlan.id).toBe("complete");
    expect(prompt?.message).toContain("Not available in your plan. Please contact us to upgrade.");
  });

  it("validates admin price updates and keeps tier progression consistent", () => {
    expect(
      validatePlanPrices({ starterCents: 8000, growthCents: 7500, completeCents: 9900 }),
    ).toEqual({ ok: false, error: "Plan prices must keep Starter <= Growth <= Complete." });
    expect(
      validatePlanPrices({ starterCents: 500, growthCents: 7500, completeCents: 9900 }).ok,
    ).toBe(false);

    const valid = validatePlanPrices({
      starterCents: 6500,
      growthCents: 8500,
      completeCents: 11000,
    });
    expect(valid.ok).toBe(true);
    const overridden = resolvePlansWithPrices({ starter: 6500, complete: 11000 });
    expect(overridden.map((p) => p.monthlyCents)).toEqual([6500, 12900, 11000]);
  });

  it("validates coupon codes, plan limits, expiry and calculates discounts safely", () => {
    expect(normaliseCouponCode("  launch 20 ")).toBe("LAUNCH20");
    expect(
      validateCouponInput({ code: "x", discountType: "percent", percentOff: 20, duration: "once" })
        .ok,
    ).toBe(false);

    const parsed = validateCouponInput({
      code: "welcome20",
      discountType: "percent",
      percentOff: 20,
      duration: "repeating",
      durationInMonths: 3,
      appliesToPlans: ["growth", "complete"],
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const coupon = { ...parsed.coupon, active: true, redemptionsUsed: 0 };
    expect(isCouponApplicable(coupon, "starter").valid).toBe(false);
    expect(isCouponApplicable(coupon, "growth").valid).toBe(true);
    expect(computeCouponDiscountCents(7500, coupon)).toEqual({
      discountCents: 1500,
      finalCents: 6000,
    });

    const fixed = {
      ...coupon,
      discountType: "amount" as const,
      percentOff: null,
      amountOffCents: 15000,
      appliesToPlans: null,
    };
    expect(computeCouponDiscountCents(6000, fixed)).toEqual({
      discountCents: 6000,
      finalCents: 0,
    });
  });
});

