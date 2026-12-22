// Admin-side billing work: plan prices, coupon codes and the subscriptions overview. Server only.
import type Stripe from "stripe";
import type { AdminDb } from "@/lib/admin-audit.server";
import { readAdminRegionalPriceRows } from "@/lib/regional-pricing.server";
import { type StripeEnv, resolveStripeClient } from "@/lib/stripe.server";
import {
  type CouponDefinition,
  type SubscriptionPlanId,
  SUBSCRIPTION_PLANS,
  getPlanById,
  parsePlanId,
  preGstCents,
} from "@/lib/subscription-rules";
import { readPlans } from "@/lib/subscriptions.server";

const PLAN_IDS: readonly SubscriptionPlanId[] = ["starter", "growth", "complete"];

async function currentPrice(stripe: Stripe, plan: SubscriptionPlanId): Promise<Stripe.Price> {
  const { lookupKey, name } = getPlanById(plan);
  const price = (await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 }))
    .data[0];
  if (!price)
    throw new Error(
      `The ${name} plan does not exist in Stripe for this mode yet. Publish the app to create it.`,
    );
  return price;
}

const productOf = (price: Stripe.Price) =>
  typeof price.product === "string" ? price.product : price.product.id;

/**
 * Replaces a plan's Stripe price with a new GST-inclusive one under the same lookup key.
 * Existing subscribers keep the price they signed up at; new checkouts use the new one.
 */
export async function replacePlanPrices(
  db: AdminDb,
  env: StripeEnv,
  prices: Record<SubscriptionPlanId, number>,
  actorId: string,
): Promise<{ changed: SubscriptionPlanId[] }> {
  const stripe = await resolveStripeClient(env);
  const changed: SubscriptionPlanId[] = [];
  const ids: Partial<Record<SubscriptionPlanId, string>> = {};
  for (const plan of PLAN_IDS) {
    const existing = await currentPrice(stripe, plan);
    ids[plan] = existing.id;
    if (existing.unit_amount === prices[plan] && existing.tax_behavior === "inclusive") continue;
    const { lookupKey } = getPlanById(plan);
    const created = await stripe.prices.create({
      product: productOf(existing),
      currency: "aud",
      unit_amount: prices[plan],
      recurring: { interval: "month" },
      tax_behavior: "inclusive",
      lookup_key: lookupKey,
      transfer_lookup_key: true,
      metadata: { ...existing.metadata, external_lookup_key: lookupKey },
    });
    await stripe.prices.update(existing.id, { active: false });
    ids[plan] = created.id;
    changed.push(plan);
  }
  const { error } = await db
    .from("subscription_plan_prices")
    .update({
      starter_cents: prices.starter,
      growth_cents: prices.growth,
      complete_cents: prices.complete,
      starter_stripe_price_id: ids.starter ?? null,
      growth_stripe_price_id: ids.growth ?? null,
      complete_stripe_price_id: ids.complete ?? null,
      updated_by: actorId,
    })
    .eq("environment", env);
  if (error)
    throw new Error("Stripe was updated but the prices could not be saved here. Save again.");

  // Keep website regional_plan_prices for Australia synchronized (ignore if table not yet provisioned).
  try {
    const dynamicDb = db as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (
            k: string,
            v: string,
          ) => { maybeSingle: () => Promise<{ data: { tax_label?: string } | null }> };
        };
        upsert: (v: Record<string, unknown>, o: { onConflict: string }) => Promise<unknown>;
      };
    };
    const existingRegional = await dynamicDb
      .from("regional_plan_prices")
      .select("tax_label")
      .eq("region_code", "au")
      .maybeSingle();
    await dynamicDb.from("regional_plan_prices").upsert(
      {
        region_code: "au",
        currency: "AUD",
        starter_cents: prices.starter,
        growth_cents: prices.growth,
        complete_cents: prices.complete,
        tax_label: existingRegional.data?.tax_label ?? "AUD · Ex GST",
        updated_by: actorId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "region_code" },
    );
  } catch {
    // Table may not exist yet; subscription_plan_prices still drives AU fallback.
  }

  return { changed };
}

type NewCoupon = Omit<CouponDefinition, "redemptionsUsed" | "active">;

/** Creates the Stripe coupon and its customer-facing code, then records them. */
export async function createCouponCode(
  db: AdminDb,
  env: StripeEnv,
  coupon: NewCoupon,
  actorId: string,
) {
  const stripe = await resolveStripeClient(env);
  const taken = await db
    .from("subscription_coupons")
    .select("id")
    .eq("environment", env)
    .eq("code", coupon.code)
    .maybeSingle();
  if (taken.data) throw new Error("That coupon code already exists.");

  const plans = coupon.appliesToPlans?.length ? coupon.appliesToPlans : null;
  const products = plans
    ? await Promise.all(plans.map(async (plan) => productOf(await currentPrice(stripe, plan))))
    : null;
  const expiresUnix = coupon.expiresAt ? Math.floor(Date.parse(coupon.expiresAt) / 1000) : null;
  if (expiresUnix !== null && expiresUnix <= Date.now() / 1000)
    throw new Error("The expiry date must be in the future.");

  const stripeCoupon = await stripe.coupons.create({
    name: coupon.code,
    duration: coupon.duration,
    ...(coupon.discountType === "percent"
      ? { percent_off: coupon.percentOff ?? 0 }
      : { amount_off: coupon.amountOffCents ?? 0, currency: "aud" }),
    ...(coupon.durationInMonths ? { duration_in_months: coupon.durationInMonths } : {}),
    ...(products ? { applies_to: { products } } : {}),
  });
  const promotion = await stripe.promotionCodes.create({
    promotion: { type: "coupon", coupon: stripeCoupon.id },
    code: coupon.code,
    ...(coupon.maxRedemptions ? { max_redemptions: coupon.maxRedemptions } : {}),
    ...(expiresUnix ? { expires_at: expiresUnix } : {}),
  });
  const { error } = await db.from("subscription_coupons").insert({
    environment: env,
    code: coupon.code,
    stripe_coupon_id: stripeCoupon.id,
    stripe_promotion_code_id: promotion.id,
    discount_type: coupon.discountType,
    percent_off: coupon.percentOff,
    amount_off_cents: coupon.amountOffCents,
    duration: coupon.duration,
    duration_in_months: coupon.durationInMonths,
    applies_to_plans: plans,
    max_redemptions: coupon.maxRedemptions,
    expires_at: coupon.expiresAt,
    created_by: actorId,
  });
  if (error) {
    await stripe.promotionCodes.update(promotion.id, { active: false });
    throw new Error("The coupon could not be saved, so it was switched off in Stripe. Try again.");
  }
}

export async function setCouponActive(db: AdminDb, couponId: string, active: boolean) {
  const { data: row } = await db
    .from("subscription_coupons")
    .select("*")
    .eq("id", couponId)
    .maybeSingle();
  if (!row || !row.stripe_promotion_code_id) throw new Error("Coupon not found.");
  const env: StripeEnv = row.environment === "live" ? "live" : "sandbox";
  const stripe = await resolveStripeClient(env);
  const promotion = await stripe.promotionCodes.update(row.stripe_promotion_code_id, { active });
  const { error } = await db
    .from("subscription_coupons")
    .update({ active: promotion.active, redemptions_used: promotion.times_redeemed })
    .eq("id", couponId);
  if (error) throw new Error("Stripe was updated but the coupon could not be saved here.");
  return row.code;
}

/** Brings each coupon's use count up to date from Stripe. A failure leaves the saved count. */
async function refreshCouponUse(db: AdminDb, env: StripeEnv) {
  const { data } = await db
    .from("subscription_coupons")
    .select("id, stripe_promotion_code_id, redemptions_used, active")
    .eq("environment", env);
  const stripe = await resolveStripeClient(env);
  await Promise.all(
    (data ?? []).map(async (row) => {
      if (!row.stripe_promotion_code_id) return;
      try {
        const promotion = await stripe.promotionCodes.retrieve(row.stripe_promotion_code_id);
        if (promotion.times_redeemed !== row.redemptions_used || promotion.active !== row.active) {
          await db
            .from("subscription_coupons")
            .update({ redemptions_used: promotion.times_redeemed, active: promotion.active })
            .eq("id", row.id);
        }
      } catch {
        // keep the saved figures
      }
    }),
  );
}

export async function readBillingOverview(db: AdminDb, env: StripeEnv) {
  await refreshCouponUse(db, env);
  const [subs, restaurants, plans, coupons, alerts, settings, priceRow, regional] =
    await Promise.all([
      db
        .from("restaurant_subscriptions")
        .select("*")
        .eq("environment", env)
        .not("status", "in", "(incomplete,incomplete_expired)")
        .order("created_at", { ascending: false }),
      db.from("restaurants").select("id, name"),
      readPlans(env),
      db
        .from("subscription_coupons")
        .select("*")
        .eq("environment", env)
        .order("created_at", { ascending: false }),
      db
        .from("admin_billing_notifications")
        .select("id, event_key, restaurant_id, title, body, is_read, created_at, metadata")
        .eq("environment", env)
        .order("created_at", { ascending: false })
        .limit(100),
      db
        .from("platform_settings")
        .select(
          "billing_notification_email, billing_notification_events, subscription_enforcement_enabled",
        )
        .eq("id", true)
        .single(),
      db
        .from("subscription_plan_prices")
        .select("starter_stripe_price_id, updated_at")
        .eq("environment", env)
        .maybeSingle(),
      readAdminRegionalPriceRows(env),
    ]);
  if (subs.error || restaurants.error || coupons.error || alerts.error || settings.error) {
    throw new Error("Could not load billing");
  }
  const names = new Map(restaurants.data.map((r) => [r.id, r.name]));
  const seen = new Set<string>();
  const latest = subs.data.filter((row) =>
    seen.has(row.restaurant_id) ? false : (seen.add(row.restaurant_id), true),
  );

  const cents = new Map(plans.map((plan) => [plan.id, plan.monthlyCents]));
  const byPlan: Record<SubscriptionPlanId, number> = { starter: 0, growth: 0, complete: 0 };
  let mrrExGstCents = 0;
  let paying = 0;
  let overdue = 0;
  let cancelling = 0;
  let ended = 0;
  for (const row of latest) {
    const plan = parsePlanId(row.plan_key);
    if (row.status === "past_due") overdue += 1;
    else if ((row.status === "active" || row.status === "trialing") && plan) {
      paying += 1;
      byPlan[plan] += 1;
      mrrExGstCents += preGstCents(cents.get(plan) ?? 0);
      if (row.cancel_at_period_end) cancelling += 1;
    } else ended += 1;
  }

  return {
    environment: env,
    plansReady: Boolean(priceRow.data?.starter_stripe_price_id),
    pricesUpdatedAt: priceRow.data?.updated_at ?? null,
    plans: plans.map((plan) => ({ id: plan.id, name: plan.name, monthlyCents: plan.monthlyCents })),
    summary: {
      mrrExGstCents,
      paying,
      overdue,
      cancelling,
      ended,
      byPlan,
      withoutPlan: restaurants.data.length - latest.length,
    },
    subscriptions: latest.map((row) => ({
      id: row.id,
      restaurantId: row.restaurant_id,
      restaurantName: names.get(row.restaurant_id) ?? "Deleted restaurant",
      planKey: parsePlanId(row.plan_key),
      status: row.status,
      monthlyCents: cents.get(parsePlanId(row.plan_key) ?? "starter") ?? 0,
      currentPeriodEnd: row.current_period_end,
      cancelAtPeriodEnd: row.cancel_at_period_end,
      scheduledPlanKey: parsePlanId(row.scheduled_plan_key),
      scheduledChangeAt: row.scheduled_change_at,
      lastSyncedAt: row.last_synced_at,
      stripeCustomerId: row.stripe_customer_id,
      canRefresh: Boolean(row.stripe_subscription_id),
    })),
    coupons: coupons.data.map((row) => ({
      id: row.id,
      code: row.code,
      discountType: row.discount_type,
      percentOff: row.percent_off,
      amountOffCents: row.amount_off_cents,
      duration: row.duration,
      durationInMonths: row.duration_in_months,
      appliesToPlans: row.applies_to_plans,
      maxRedemptions: row.max_redemptions,
      redemptionsUsed: row.redemptions_used,
      expiresAt: row.expires_at,
      active: row.active,
    })),
    alerts: alerts.data
      .filter(
        (row) =>
          !(
            typeof row.metadata === "object" &&
            row.metadata !== null &&
            !Array.isArray(row.metadata) &&
            row.metadata["muted"] === true
          ),
      )
      .map((row) => ({
        id: row.id,
        eventKey: row.event_key,
        restaurantId: row.restaurant_id,
        restaurantName: row.restaurant_id ? (names.get(row.restaurant_id) ?? null) : null,
        title: row.title,
        body: row.body,
        isRead: row.is_read,
        createdAt: row.created_at,
      })),
    settings: {
      billingEmail: settings.data.billing_notification_email ?? "",
      events: settings.data.billing_notification_events,
      enforcement: settings.data.subscription_enforcement_enabled,
    },
    planOrder: SUBSCRIPTION_PLANS.map((plan) => plan.id),
    regionalPlans: regional.rows,
    regionalTableReady: regional.tableReady,
  };
}
