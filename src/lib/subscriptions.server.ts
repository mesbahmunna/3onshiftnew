// 3onShift package access checks and public pricing reads. Server only.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { paymentsEnvFromToken } from "@/lib/payout-rules";
import { type StripeEnv } from "@/lib/stripe.server";
import {
  type AccessDecision,
  type PlanDefinition,
  type SubscriptionPlanId,
  type SubscriptionService,
  evaluatePackageAccess,
  parsePlanId,
  resolvePlansWithPrices,
} from "@/lib/subscription-rules";

export type CheckoutStart = { clientSecret: string; publishableKey: string } | { error: string };
export type PlanChangePreview = {
  kind: "upgrade" | "downgrade";
  dueNowCents: number | null;
  effectiveAt: string | null;
};
export type PlanChangeResult = {
  applied: boolean;
  kind: "upgrade" | "downgrade";
  effectiveAt: string | null;
};

/** The environment this running build takes guest order payments in; null when payments are not set up. */
export function buildPaymentsEnv(): StripeEnv | null {
  return paymentsEnvFromToken(import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"]);
}

/**
 * Centralised package access check used by guest entry points (phone voice,
 * website chat/talk/orders, bookings) and portal endpoints alike.
 * Driven strictly by admin-assigned `restaurants.package` — never Stripe state.
 */
export async function checkServiceAccess(
  restaurantId: string,
  service: SubscriptionService,
): Promise<AccessDecision> {
  const { data } = await supabaseAdmin
    .from("restaurants")
    .select("package")
    .eq("id", restaurantId)
    .maybeSingle();
  return evaluatePackageAccess(parsePlanId(data?.package), service);
}

export async function readPlans(env: StripeEnv = "live"): Promise<PlanDefinition[]> {
  const { data: regionalAu } = await supabaseAdmin
    .from("regional_plan_prices")
    .select("starter_cents, growth_cents, complete_cents")
    .eq("region_code", "au")
    .maybeSingle();
  if (regionalAu) {
    return resolvePlansWithPrices({
      starter: regionalAu.starter_cents,
      growth: regionalAu.growth_cents,
      complete: regionalAu.complete_cents,
    });
  }
  const { data } = await supabaseAdmin
    .from("subscription_plan_prices")
    .select("starter_cents, growth_cents, complete_cents")
    .eq("environment", env)
    .maybeSingle();
  return resolvePlansWithPrices(
    data
      ? {
          starter: data.starter_cents,
          growth: data.growth_cents,
          complete: data.complete_cents,
        }
      : null,
  );
}

export type { SubscriptionPlanId };
