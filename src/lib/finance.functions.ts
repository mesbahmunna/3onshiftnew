import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FINANCE_PERIODS, periodStartUnix } from "./finance-rules";
import { recordAdminAction, restaurantName } from "./admin-audit.server";
import { readBalance, readPayouts, requireFinanceAdmin } from "./finance.server";
import { payoutState } from "./payout-rules";
import { type PayoutRow, syncPayoutAccount } from "./payouts.server";
import { getStripeErrorMessage } from "./stripe.server";

const environment = z.enum(["sandbox", "live"]);

function accountView(row: PayoutRow | null) {
  return {
    state: payoutState(
      row && {
        detailsSubmitted: row.details_submitted,
        chargesEnabled: row.charges_enabled,
        payoutsEnabled: row.payouts_enabled,
        requirementsDue: row.requirements_due,
      },
    ),
    bankLast4: row?.bank_last4 ?? null,
    checkedAt: row?.checked_at ?? null,
    outstanding: row?.requirements_due.length ?? 0,
  };
}

/** One restaurant's balance and payouts, read from Stripe. Owners only. */
export const getRestaurantFinance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ restaurantId: z.string().uuid(), environment, period: z.enum(FINANCE_PERIODS) }),
  )
  .handler(async ({ data, context }) => {
    const owner = await context.supabase.rpc("has_restaurant_role", {
      _restaurant_id: data.restaurantId,
      _roles: ["owner"],
    });
    if (owner.error || !owner.data) throw new Error("Only the restaurant owner can see finance");
    // Read through the signed-in user's access, so another restaurant's account is never returned.
    const { data: row, error } = await context.supabase
      .from("restaurant_payout_accounts")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .eq("environment", data.environment)
      .maybeSingle();
    if (error) throw new Error("You do not have access to this restaurant");
    if (!row) return { account: accountView(null), balance: null, payouts: [], error: null };

    let current = row;
    try {
      current = await syncPayoutAccount(data.environment, row);
    } catch (syncError) {
      console.error("Finance status refresh failed:", getStripeErrorMessage(syncError));
    }
    try {
      const [balance, payouts] = await Promise.all([
        readBalance(data.environment, row.stripe_account_id),
        readPayouts(
          data.environment,
          row.stripe_account_id,
          periodStartUnix(data.period, Date.now()),
        ),
      ]);
      return { account: accountView(current), balance, payouts, error: null };
    } catch (stripeError) {
      console.error("Finance read failed:", getStripeErrorMessage(stripeError));
      return {
        account: accountView(current),
        balance: null,
        payouts: [],
        error:
          "The payment provider couldn't share your balance right now. Please try again shortly.",
      };
    }
  });

/** Every restaurant's payout account status plus 3onShift's own balance. Platform admins only. */
export const getAdminFinance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ environment }))
  .handler(async ({ data, context }) => {
    const db = await requireFinanceAdmin(context.userId);
    const [restaurants, accounts] = await Promise.all([
      db.from("restaurants").select("id, name").order("name"),
      db.from("restaurant_payout_accounts").select("*").eq("environment", data.environment),
    ]);
    if (restaurants.error || accounts.error) throw new Error("Could not load payout accounts");
    const byRestaurant = new Map(accounts.data.map((row) => [row.restaurant_id, row]));

    let platform: Awaited<ReturnType<typeof readBalance>> | null = null;
    let platformError: string | null = null;
    try {
      platform = await readBalance(data.environment);
    } catch (stripeError) {
      console.error("Platform balance read failed:", getStripeErrorMessage(stripeError));
      platformError = "The payment provider couldn't share 3onShift's balance right now.";
    }
    return {
      platform,
      platformError,
      restaurants: restaurants.data.map((restaurant) => ({
        id: restaurant.id,
        name: restaurant.name,
        ...accountView(byRestaurant.get(restaurant.id) ?? null),
      })),
    };
  });

/** Re-reads one restaurant's payout account from Stripe. Platform admins only. */
export const adminRefreshPayoutAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid(), environment }))
  .handler(async ({ data, context }): Promise<{ ok: true } | { error: string }> => {
    const db = await requireFinanceAdmin(context.userId);
    const { data: row } = await db
      .from("restaurant_payout_accounts")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .eq("environment", data.environment)
      .maybeSingle();
    if (!row) return { error: "This restaurant hasn't started payout setup." };
    try {
      await syncPayoutAccount(data.environment, row);
      await recordAdminAction(db, context.userId, {
        action: "finance.payout_refresh",
        targetType: "restaurant",
        targetId: data.restaurantId,
        label: await restaurantName(db, data.restaurantId),
        restaurantId: data.restaurantId,
        details: { environment: data.environment },
      });
      return { ok: true };
    } catch (stripeError) {
      console.error("Admin payout refresh failed:", getStripeErrorMessage(stripeError));
      return { error: "The payment provider couldn't refresh this account right now." };
    }
  });
