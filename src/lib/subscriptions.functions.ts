import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { parsePlanId } from "./subscription-rules";
import {
  type CheckoutStart,
  type PlanChangePreview,
  type PlanChangeResult,
  buildPaymentsEnv,
  readPlans,
} from "./subscriptions.server";

type AuthContext = { supabase: SupabaseClient<Database>; userId: string };

const scope = z.object({ restaurantId: z.string().uuid(), environment: z.enum(["sandbox", "live"]) });
const withPlan = scope.extend({ planKey: z.enum(["starter", "growth", "complete"]) });

async function requireOwner(context: AuthContext, restaurantId: string) {
  const { data, error } = await context.supabase.rpc("has_restaurant_role", {
    _restaurant_id: restaurantId,
    _roles: ["owner"],
  });
  if (error || !data) throw new Error("Only the restaurant owner can view this package.");
}

/** Prices shown on the public pricing page. No sign-in; amounts only. */
export const getPublicPlans = createServerFn({ method: "GET" }).handler(async () => {
  const plans = await readPlans(buildPaymentsEnv() ?? "live");
  return plans.map((plan) => ({ id: plan.id, monthlyCents: plan.monthlyCents }));
});

/** Public per-country website pricing overrides (with automatic fallback to region defaults). */
export const getPublicRegionalPlans = createServerFn({ method: "GET" }).handler(async () => {
  const { readRegionalPricingOverrides } = await import("@/lib/regional-pricing.server");
  const { overrides } = await readRegionalPricingOverrides(buildPaymentsEnv() ?? "live");
  return overrides;
});

/** Public root bootstrap data: pricing overrides plus public Supabase connection info for browser hydration. */
export const getPublicRootBootstrap = createServerFn({ method: "GET" }).handler(async () => {
  let regionalOverrides: Awaited<ReturnType<typeof getPublicRegionalPlans>> = {};
  try {
    const { readRegionalPricingOverrides } = await import("@/lib/regional-pricing.server");
    const { overrides } = await readRegionalPricingOverrides(buildPaymentsEnv() ?? "live");
    regionalOverrides = overrides;
  } catch {
    regionalOverrides = {};
  }
  return {
    regionalOverrides,
    supabaseConfig: {
      url: process.env["VITE_SUPABASE_URL"] || process.env["SUPABASE_URL"] || "",
      publishableKey:
        process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
        process.env["SUPABASE_PUBLISHABLE_KEY"] ||
        "",
    },
  };
});

const RETIRED_BILLING_MESSAGE =
  "Subscriptions are managed externally. Please contact us if you need to change your package.";

/** The owner's view of one restaurant's assigned package (no Stripe billing state). */
export const getSubscription = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope)
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.restaurantId);
    const [{ data: row, error }, plans] = await Promise.all([
      context.supabase
        .from("restaurants")
        .select("package")
        .eq("id", data.restaurantId)
        .maybeSingle(),
      readPlans("live"),
    ]);
    if (error) throw new Error("Could not load the package");
    const assigned = parsePlanId(row?.package);
    return {
      plans: plans.map((plan) => ({
        id: plan.id,
        name: plan.name,
        monthlyCents: plan.monthlyCents,
        tagline: plan.tagline,
        rank: plan.rank,
      })),
      packageId: assigned,
      subscription: null,
    };
  });

export const startCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(withPlan)
  .handler(async (): Promise<CheckoutStart> => ({ error: RETIRED_BILLING_MESSAGE }));

export const previewChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(withPlan)
  .handler(async (): Promise<PlanChangePreview | { error: string }> => ({ error: RETIRED_BILLING_MESSAGE }));

export const changeSubscriptionPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(withPlan)
  .handler(async (): Promise<PlanChangeResult | { error: string }> => ({ error: RETIRED_BILLING_MESSAGE }));

export const keepCurrentPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope)
  .handler(async (): Promise<{ ok: true } | { error: string }> => ({ error: RETIRED_BILLING_MESSAGE }));

export const setSubscriptionCancellation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope.extend({ cancel: z.boolean() }))
  .handler(async (): Promise<{ ok: true } | { error: string }> => ({ error: RETIRED_BILLING_MESSAGE }));

export const openBillingPortal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope)
  .handler(async (): Promise<{ url: string } | { error: string }> => ({ error: RETIRED_BILLING_MESSAGE }));

export const confirmCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope)
  .handler(async (): Promise<{ ok: true } | { error: string }> => ({ error: RETIRED_BILLING_MESSAGE }));
