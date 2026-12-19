// Pure rules for 3onShift software subscriptions, access checks, plan changes and revenue.
// Kept environment-agnostic and independent of Stripe/Supabase SDK calls so tests cover every rule.

export type SubscriptionPlanId = "starter" | "growth" | "complete";
export type SubscriptionService = "phone_orders" | "website_widget" | "reservations";
export type SubscriptionStatus =
  | "none"
  | "incomplete"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid";

export type PlanDefinition = {
  id: SubscriptionPlanId;
  name: string;
  lookupKey: string;
  monthlyCents: number;
  currency: "aud";
  taxBehavior: "inclusive";
  gstRatePercent: number;
  rank: number;
  tagline: string;
  services: readonly SubscriptionService[];
};

export const SUBSCRIPTION_PLANS: readonly PlanDefinition[] = [
  {
    id: "starter",
    name: "Starter",
    lookupKey: "dineline_starter_monthly_aud",
    monthlyCents: 9900,
    currency: "aud",
    taxBehavior: "inclusive",
    gstRatePercent: 10,
    rank: 1,
    tagline: "AI Phone, Orders & Menu Setup.",
    services: ["phone_orders"],
  },
  {
    id: "growth",
    name: "Growth",
    lookupKey: "dineline_growth_monthly_aud",
    monthlyCents: 12900,
    currency: "aud",
    taxBehavior: "inclusive",
    gstRatePercent: 10,
    rank: 2,
    tagline: "Starter plus Website Chat & Talk Widget.",
    services: ["phone_orders", "website_widget"],
  },
  {
    id: "complete",
    name: "Complete",
    lookupKey: "dineline_complete_monthly_aud",
    monthlyCents: 15900,
    currency: "aud",
    taxBehavior: "inclusive",
    gstRatePercent: 10,
    rank: 3,
    tagline: "Growth plus Table Reservations & Website Embed.",
    services: ["phone_orders", "website_widget", "reservations"],
  },
];

export const SUBSCRIPTION_LOOKUP_KEY_TO_PLAN: Record<string, SubscriptionPlanId> = {
  dineline_starter_monthly_aud: "starter",
  dineline_growth_monthly_aud: "growth",
  dineline_complete_monthly_aud: "complete",
};

export function parsePlanId(value: unknown): SubscriptionPlanId | null {
  return value === "starter" || value === "growth" || value === "complete" ? value : null;
}

export function getPlanById(planId: SubscriptionPlanId): PlanDefinition {
  const plan = SUBSCRIPTION_PLANS.find((item) => item.id === planId);
  if (!plan) throw new Error(`Unknown plan: ${planId}`);
  return plan;
}

export function planFromLookupKey(lookupKey: string | null | undefined): SubscriptionPlanId | null {
  if (!lookupKey) return null;
  return SUBSCRIPTION_LOOKUP_KEY_TO_PLAN[lookupKey] ?? null;
}

/** Excludes the 1/11 Australian GST component from GST-inclusive prices for contract MRR reporting. */
export function preGstCents(gstInclusiveCents: number, gstRatePercent = 10): number {
  return Math.round((gstInclusiveCents * 100) / (100 + gstRatePercent));
}

export type PlanChangeKind = "same" | "upgrade" | "downgrade";

export function classifyPlanChange(
  currentPlan: SubscriptionPlanId,
  targetPlan: SubscriptionPlanId,
): { kind: PlanChangeKind; timing: "none" | "immediate" | "next_period" } {
  if (currentPlan === targetPlan) return { kind: "same", timing: "none" };
  const currentRank = getPlanById(currentPlan).rank;
  const targetRank = getPlanById(targetPlan).rank;
  return targetRank > currentRank
    ? { kind: "upgrade", timing: "immediate" }
    : { kind: "downgrade", timing: "next_period" };
}

export type SubscriptionAccessRecord = {
  planId: SubscriptionPlanId | null;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  scheduledPlanId?: SubscriptionPlanId | null;
};

export type AccessDecision = {
  allowed: boolean;
  reason:
    | "grace_no_subscription"
    | "active_plan"
    | "retry_grace"
    | "cancel_grace"
    | "plan_upgrade_required"
    | "subscription_expired";
};

function isBeforePeriodEnd(currentPeriodEnd: string | null, nowMs: number): boolean {
  if (!currentPeriodEnd) return false;
  const endMs = Date.parse(currentPeriodEnd);
  return Number.isFinite(endMs) && nowMs < endMs;
}

/**
 * Approved service access rules:
 * - Existing restaurants with no paid subscription (`status === "none"`) keep access during the grace period
 *   when `enforceSubscriptions` is false.
 * - Active/trialing and `past_due` (during Stripe's retry window before period expiry) keep the current plan's services.
 * - Cancelled subscriptions keep access until `currentPeriodEnd` when `cancelAtPeriodEnd` is true.
 * - Expired / final unpaid subscriptions disable new paid-service activity while retaining history/billing/exports.
 */
export function evaluateServiceAccess(
  record: SubscriptionAccessRecord | null,
  service: SubscriptionService,
  opts: { nowMs?: number; enforceSubscriptions?: boolean } = {},
): AccessDecision {
  const nowMs = opts.nowMs ?? Date.now();
  const enforce = opts.enforceSubscriptions ?? false;

  if (!record || record.status === "none") {
    return enforce
      ? { allowed: false, reason: "subscription_expired" }
      : { allowed: true, reason: "grace_no_subscription" };
  }

  const plan = record.planId ? getPlanById(record.planId) : null;
  if (!plan) {
    return enforce
      ? { allowed: false, reason: "subscription_expired" }
      : { allowed: true, reason: "grace_no_subscription" };
  }

  const periodStillValid = isBeforePeriodEnd(record.currentPeriodEnd, nowMs);
  let activeForPeriod = false;
  let reason: AccessDecision["reason"] = "subscription_expired";

  if (record.status === "active" || record.status === "trialing") {
    activeForPeriod = true;
    reason = record.cancelAtPeriodEnd ? "cancel_grace" : "active_plan";
  } else if (record.status === "past_due") {
    // Keep access during Stripe's retry window (or while paid-through period has not elapsed).
    activeForPeriod = record.currentPeriodEnd ? periodStillValid : true;
    reason = "retry_grace";
  } else if (record.status === "canceled" && record.cancelAtPeriodEnd && periodStillValid) {
    activeForPeriod = true;
    reason = "cancel_grace";
  }

  if (!activeForPeriod) {
    return { allowed: false, reason: "subscription_expired" };
  }

  if (!plan.services.includes(service)) {
    return { allowed: false, reason: "plan_upgrade_required" };
  }

  return { allowed: true, reason };
}

/**
 * Package-based access rules (admin-assigned `restaurants.package`):
 * - Null / unassigned restaurants preserve existing working access during transition.
 * - Assigned `starter` | `growth` | `complete` exposes only its included services.
 */
export function evaluatePackageAccess(
  packageId: SubscriptionPlanId | null | undefined,
  service: SubscriptionService,
): AccessDecision {
  if (!packageId) {
    return { allowed: true, reason: "grace_no_subscription" };
  }
  const plan = getPlanById(packageId);
  if (!plan.services.includes(service)) {
    return { allowed: false, reason: "plan_upgrade_required" };
  }
  return { allowed: true, reason: "active_plan" };
}

export type OwnerSubscriptionBadge =
  | "none"
  | "active"
  | "cancelling"
  | "past_due"
  | "incomplete"
  | "ended";

export function subscriptionDisplayStatus(
  record: SubscriptionAccessRecord | null,
  nowMs = Date.now(),
): { badge: OwnerSubscriptionBadge; label: string; canUndoCancel: boolean } {
  if (!record || record.status === "none") {
    return { badge: "none", label: "No paid subscription", canUndoCancel: false };
  }
  if (record.status === "incomplete") {
    return { badge: "incomplete", label: "Payment pending", canUndoCancel: false };
  }
  if (record.status === "past_due") {
    return { badge: "past_due", label: "Payment overdue", canUndoCancel: false };
  }
  if (record.status === "unpaid") {
    return { badge: "ended", label: "Subscription ended", canUndoCancel: false };
  }
  if (record.status === "canceled") {
    if (record.cancelAtPeriodEnd && isBeforePeriodEnd(record.currentPeriodEnd, nowMs)) {
      return { badge: "cancelling", label: "Cancels at period end", canUndoCancel: true };
    }
    return { badge: "ended", label: "Subscription ended", canUndoCancel: false };
  }
  if (record.cancelAtPeriodEnd) {
    return {
      badge: "cancelling",
      label: "Cancels at period end",
      canUndoCancel: record.currentPeriodEnd ? isBeforePeriodEnd(record.currentPeriodEnd, nowMs) : true,
    };
  }
  return { badge: "active", label: "Active", canUndoCancel: false };
}

/**
 * Stripe API 2026-03-25.dahlia places current_period_start/end on subscription items
 * rather than reliably on top-level Subscription. Fall back cleanly to legacy fields.
 */
export function extractSubscriptionPeriodBounds(subscription: {
  current_period_start?: number | null;
  current_period_end?: number | null;
  items?: {
    data?: ReadonlyArray<{
      current_period_start?: number | null;
      current_period_end?: number | null;
    }>;
  };
}): { currentPeriodStart: string | null; currentPeriodEnd: string | null } {
  const firstItem = subscription.items?.data?.[0];
  const startUnix = firstItem?.current_period_start ?? subscription.current_period_start ?? null;
  const endUnix = firstItem?.current_period_end ?? subscription.current_period_end ?? null;
  return {
    currentPeriodStart: typeof startUnix === "number" ? new Date(startUnix * 1000).toISOString() : null,
    currentPeriodEnd: typeof endUnix === "number" ? new Date(endUnix * 1000).toISOString() : null,
  };
}

/**
 * Recurring contract value (excl. GST), excluding cancelled/expired and overdue accounts
 * (reported separately so MRR never mixes cash collected or overdue balances).
 */
export function computeMrrSummary(
  subscriptions: ReadonlyArray<{
    planId: SubscriptionPlanId | null;
    status: SubscriptionStatus;
  }>,
): {
  mrrExGstCents: number;
  activeCount: number;
  overdueCount: number;
  byPlan: Record<SubscriptionPlanId, number>;
} {
  let mrrExGstCents = 0;
  let activeCount = 0;
  let overdueCount = 0;
  const byPlan: Record<SubscriptionPlanId, number> = { starter: 0, growth: 0, complete: 0 };

  for (const sub of subscriptions) {
    if (sub.status === "past_due") {
      overdueCount += 1;
      continue;
    }
    if ((sub.status === "active" || sub.status === "trialing") && sub.planId) {
      const plan = getPlanById(sub.planId);
      activeCount += 1;
      byPlan[sub.planId] += 1;
      mrrExGstCents += preGstCents(plan.monthlyCents, plan.gstRatePercent);
    }
  }
  return { mrrExGstCents, activeCount, overdueCount, byPlan };
}

const PLAN_INTENT_KEY = "dineline.selected_plan";

export function savePlanIntent(planId: SubscriptionPlanId): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PLAN_INTENT_KEY, planId);
  } catch {
    // Ignore storage access errors in private browsing.
  }
}

export function readPlanIntent(): SubscriptionPlanId | null {
  if (typeof window === "undefined") return null;
  try {
    return parsePlanId(window.sessionStorage.getItem(PLAN_INTENT_KEY));
  } catch {
    return null;
  }
}

export function clearPlanIntent(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PLAN_INTENT_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

// ----- Higher-tier feature lock labels (visible-but-locked UI) -----

export const SERVICE_REQUIRED_PLAN: Record<SubscriptionService, SubscriptionPlanId> = {
  phone_orders: "starter",
  website_widget: "growth",
  reservations: "complete",
};

export const SERVICE_LABELS: Record<SubscriptionService, string> = {
  phone_orders: "AI phone receptionist, orders & menu setup",
  website_widget: "Website Chat & Talk Widget",
  reservations: "Table reservations & website booking embed",
};

export function requiredPlanForService(service: SubscriptionService): PlanDefinition {
  return getPlanById(SERVICE_REQUIRED_PLAN[service]);
}

export function upgradePromptForService(
  decision: AccessDecision,
  service: SubscriptionService,
  customMonthlyCents?: number,
): { title: string; message: string; requiredPlan: PlanDefinition } | null {
  if (decision.allowed) return null;
  const requiredPlan = requiredPlanForService(service);
  const effectiveCents = customMonthlyCents ?? requiredPlan.monthlyCents;
  if (decision.reason === "subscription_expired") {
    return {
      requiredPlan,
      title: "Subscription ended",
      message: `Upgrade your plan for this feature. ${SERVICE_LABELS[service]} requires an active ${requiredPlan.name} plan or higher.`,
    };
  }
  return {
    requiredPlan,
    title: `Requires ${requiredPlan.name} plan`,
    message: `Not available in your plan. Please contact us to upgrade. ${SERVICE_LABELS[service]} requires the ${requiredPlan.name} plan ($${Math.round(effectiveCents / 100)} AUD/mo Ex GST).`,
  };
}

// ----- Admin configurable plan pricing -----

export const SUBSCRIPTION_PRICE_BOUNDS = {
  minCents: 1000, // $10 AUD
  maxCents: 100_000, // $1,000 AUD
} as const;

export type PlanPriceOverrides = Partial<Record<SubscriptionPlanId, number>>;

export function validatePlanPrices(input: {
  starterCents: number;
  growthCents: number;
  completeCents: number;
}): { ok: true; prices: Record<SubscriptionPlanId, number> } | { ok: false; error: string } {
  const entries: [string, number][] = [
    ["Starter", input.starterCents],
    ["Growth", input.growthCents],
    ["Complete", input.completeCents],
  ];
  for (const [label, cents] of entries) {
    if (!Number.isInteger(cents)) {
      return { ok: false, error: `${label} price must be a whole number of cents.` };
    }
    if (cents < SUBSCRIPTION_PRICE_BOUNDS.minCents || cents > SUBSCRIPTION_PRICE_BOUNDS.maxCents) {
      return {
        ok: false,
        error: `${label} price must be between $${SUBSCRIPTION_PRICE_BOUNDS.minCents / 100} and $${SUBSCRIPTION_PRICE_BOUNDS.maxCents / 100} AUD.`,
      };
    }
  }
  if (input.starterCents > input.growthCents || input.growthCents > input.completeCents) {
    return {
      ok: false,
      error: "Plan prices must keep Starter <= Growth <= Complete.",
    };
  }
  return {
    ok: true,
    prices: {
      starter: input.starterCents,
      growth: input.growthCents,
      complete: input.completeCents,
    },
  };
}

export function resolvePlansWithPrices(
  overrides: PlanPriceOverrides | null | undefined,
): PlanDefinition[] {
  return SUBSCRIPTION_PLANS.map((plan) => {
    const customCents = overrides?.[plan.id];
    if (
      typeof customCents === "number" &&
      Number.isInteger(customCents) &&
      customCents >= SUBSCRIPTION_PRICE_BOUNDS.minCents &&
      customCents <= SUBSCRIPTION_PRICE_BOUNDS.maxCents
    ) {
      return { ...plan, monthlyCents: customCents };
    }
    return plan;
  });
}

// ----- Admin coupon & promotion code rules -----

export type CouponDiscountType = "percent" | "amount";
export type CouponDuration = "once" | "repeating" | "forever";

export type CouponDefinition = {
  code: string;
  discountType: CouponDiscountType;
  percentOff: number | null;
  amountOffCents: number | null;
  duration: CouponDuration;
  durationInMonths: number | null;
  appliesToPlans: SubscriptionPlanId[] | null;
  maxRedemptions: number | null;
  redemptionsUsed: number;
  expiresAt: string | null;
  active: boolean;
};

const COUPON_CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,23}$/;

export function normaliseCouponCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function validateCouponInput(input: {
  code: string;
  discountType: CouponDiscountType;
  percentOff?: number | null;
  amountOffCents?: number | null;
  duration: CouponDuration;
  durationInMonths?: number | null;
  appliesToPlans?: SubscriptionPlanId[] | null;
  maxRedemptions?: number | null;
  expiresAt?: string | null;
}): { ok: true; coupon: Omit<CouponDefinition, "redemptionsUsed" | "active"> } | { ok: false; error: string } {
  const code = normaliseCouponCode(input.code);
  if (!COUPON_CODE_RE.test(code)) {
    return {
      ok: false,
      error: "Coupon code must be 3-24 letters, numbers, hyphens or underscores.",
    };
  }

  let percentOff: number | null = null;
  let amountOffCents: number | null = null;

  if (input.discountType === "percent") {
    const pct = input.percentOff ?? 0;
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) {
      return { ok: false, error: "Percentage discount must be between 1% and 100%." };
    }
    percentOff = pct;
  } else {
    const cents = input.amountOffCents ?? 0;
    if (!Number.isInteger(cents) || cents < 100 || cents > SUBSCRIPTION_PRICE_BOUNDS.maxCents) {
      return { ok: false, error: "Fixed AUD discount must be at least $1 AUD." };
    }
    amountOffCents = cents;
  }

  let durationInMonths: number | null = null;
  if (input.duration === "repeating") {
    const months = input.durationInMonths ?? 0;
    if (!Number.isInteger(months) || months < 1 || months > 36) {
      return { ok: false, error: "Repeating duration must be between 1 and 36 months." };
    }
    durationInMonths = months;
  }

  const maxRedemptions =
    input.maxRedemptions === null || input.maxRedemptions === undefined
      ? null
      : input.maxRedemptions;
  if (maxRedemptions !== null && (!Number.isInteger(maxRedemptions) || maxRedemptions < 1)) {
    return { ok: false, error: "Max redemptions must be at least 1." };
  }

  let expiresAt: string | null = null;
  if (input.expiresAt && input.expiresAt.trim()) {
    const parsed = Date.parse(input.expiresAt);
    if (!Number.isFinite(parsed)) {
      return { ok: false, error: "Expiry date is invalid." };
    }
    expiresAt = new Date(parsed).toISOString();
  }

  const plans =
    input.appliesToPlans && input.appliesToPlans.length > 0
      ? [...new Set(input.appliesToPlans)]
      : null;

  return {
    ok: true,
    coupon: {
      code,
      discountType: input.discountType,
      percentOff,
      amountOffCents,
      duration: input.duration,
      durationInMonths,
      appliesToPlans: plans,
      maxRedemptions,
      expiresAt,
    },
  };
}

export function isCouponApplicable(
  coupon: CouponDefinition,
  planId: SubscriptionPlanId,
  nowMs = Date.now(),
): { valid: true } | { valid: false; reason: string } {
  if (!coupon.active) return { valid: false, reason: "This coupon code is inactive." };
  if (coupon.expiresAt && Date.parse(coupon.expiresAt) <= nowMs) {
    return { valid: false, reason: "This coupon code has expired." };
  }
  if (coupon.maxRedemptions !== null && coupon.redemptionsUsed >= coupon.maxRedemptions) {
    return { valid: false, reason: "This coupon code has reached its redemption limit." };
  }
  if (coupon.appliesToPlans && coupon.appliesToPlans.length > 0 && !coupon.appliesToPlans.includes(planId)) {
    return { valid: false, reason: "This coupon code does not apply to the selected plan." };
  }
  return { valid: true };
}

export function computeCouponDiscountCents(
  baseCents: number,
  coupon: CouponDefinition,
): { discountCents: number; finalCents: number } {
  const rawDiscount =
    coupon.discountType === "percent"
      ? Math.round((baseCents * (coupon.percentOff ?? 0)) / 100)
      : (coupon.amountOffCents ?? 0);
  const discountCents = Math.max(0, Math.min(baseCents, rawDiscount));
  return {
    discountCents,
    finalCents: baseCents - discountCents,
  };
}

