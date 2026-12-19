import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PHONE_PUBLIC_ORIGIN } from "./phone-rules";
import { isConnectNotEnabled, payoutState, safeReturnOrigin } from "./payout-rules";
import {
  type PayoutRow,
  ensurePayoutAccount,
  payoutDashboardUrl,
  payoutOnboardingUrl,
  syncPayoutAccount,
} from "./payouts.server";
import { getStripeErrorMessage } from "./stripe.server";

type AuthContext = { supabase: SupabaseClient<Database>; userId: string };

const input = z.object({
  restaurantId: z.string().uuid(),
  environment: z.enum(["sandbox", "live"]),
});

type LinkResult = { url: string } | { error: string; code: "not_enabled" | "failed" };

async function requireOwner(context: AuthContext, restaurantId: string) {
  const { data, error } = await context.supabase.rpc("has_restaurant_role", {
    _restaurant_id: restaurantId,
    _roles: ["owner"],
  });
  if (error || !data) throw new Error("Only the restaurant owner can set up payouts");
}

function view(row: PayoutRow | null) {
  const facts = row && {
    detailsSubmitted: row.details_submitted,
    chargesEnabled: row.charges_enabled,
    payoutsEnabled: row.payouts_enabled,
    requirementsDue: row.requirements_due,
  };
  return {
    state: payoutState(facts),
    bankLast4: row?.bank_last4 ?? null,
    checkedAt: row?.checked_at ?? null,
    outstanding: row?.requirements_due.length ?? 0,
  };
}

function failure(error: unknown): LinkResult {
  const message = getStripeErrorMessage(error);
  console.error("Payout setup failed:", message);
  return isConnectNotEnabled(message)
    ? {
        code: "not_enabled",
        error:
          "Payout setup isn't open yet. 3onShift still has to switch on restaurant payouts with its payment provider.",
      }
    : { code: "failed", error: "The payment provider couldn't start this right now. Please try again shortly." };
}

export const getPayoutStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    // Read through the signed-in user's access, so another restaurant's account is never returned.
    const { data: row, error } = await context.supabase
      .from("restaurant_payout_accounts")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .eq("environment", data.environment)
      .maybeSingle();
    if (error) throw new Error("You do not have access to this restaurant");
    if (!row) return { ...view(null), stale: false };
    try {
      return { ...view(await syncPayoutAccount(data.environment, row)), stale: false };
    } catch (syncError) {
      console.error("Payout status refresh failed:", getStripeErrorMessage(syncError));
      return { ...view(row), stale: true };
    }
  });

export const startPayoutSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }): Promise<LinkResult> => {
    await requireOwner(context, data.restaurantId);
    const { data: restaurant, error } = await context.supabase
      .from("restaurants")
      .select("id, name")
      .eq("id", data.restaurantId)
      .single();
    if (error) throw new Error("You do not have access to this restaurant");
    const email = context.claims["email"];
    const origin = safeReturnOrigin(getRequestHeader("origin"), PHONE_PUBLIC_ORIGIN);
    try {
      const row = await ensurePayoutAccount(
        data.environment,
        restaurant,
        typeof email === "string" ? email : null,
      );
      return { url: await payoutOnboardingUrl(data.environment, row.stripe_account_id, origin) };
    } catch (stripeError) {
      return failure(stripeError);
    }
  });

export const openPayoutDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }): Promise<LinkResult> => {
    await requireOwner(context, data.restaurantId);
    const { data: row } = await context.supabase
      .from("restaurant_payout_accounts")
      .select("stripe_account_id")
      .eq("restaurant_id", data.restaurantId)
      .eq("environment", data.environment)
      .maybeSingle();
    if (!row) return { code: "failed", error: "Set up your payout account first." };
    try {
      return { url: await payoutDashboardUrl(data.environment, row.stripe_account_id) };
    } catch (stripeError) {
      return failure(stripeError);
    }
  });
