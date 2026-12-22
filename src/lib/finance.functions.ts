import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FINANCE_PERIODS, periodStartUnix, summarizeOrderCharges } from "./finance-rules";
import { recordAdminAction, restaurantName } from "./admin-audit.server";
import { readBalance, readOrderCharges, readPayouts, requireFinanceAdmin } from "./finance.server";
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

/** One restaurant's balance, payouts, and Stripe-reported order sales/fees. Owners only. */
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

    const sinceUnix = periodStartUnix(data.period, Date.now());
    let charges: Awaited<ReturnType<typeof readOrderCharges>> = [];
    let chargesError: string | null = null;
    try {
      charges = await readOrderCharges(data.environment, sinceUnix, data.restaurantId);
    } catch (stripeError) {
      console.error("Finance charges read failed:", getStripeErrorMessage(stripeError));
      chargesError = "The payment provider couldn't share your sales and fee breakdown right now.";
    }
    const salesSummary = summarizeOrderCharges(charges);

    if (!row) {
      return {
        account: accountView(null),
        balance: null,
        payouts: [],
        salesSummary,
        charges,
        error: chargesError,
      };
    }

    let current = row;
    try {
      current = await syncPayoutAccount(data.environment, row);
    } catch (syncError) {
      console.error("Finance status refresh failed:", getStripeErrorMessage(syncError));
    }
    try {
      const [balance, payouts] = await Promise.all([
        readBalance(data.environment, row.stripe_account_id),
        readPayouts(data.environment, row.stripe_account_id, sinceUnix),
      ]);
      return {
        account: accountView(current),
        balance,
        payouts,
        salesSummary,
        charges,
        error: chargesError,
      };
    } catch (stripeError) {
      console.error("Finance read failed:", getStripeErrorMessage(stripeError));
      return {
        account: accountView(current),
        balance: null,
        payouts: [],
        salesSummary,
        charges,
        error:
          "The payment provider couldn't share your balance right now. Please try again shortly.",
      };
    }
  });

/** Every restaurant's payout account status, 3onShift's balance, and Stripe-reported order totals. Platform admins only. */
export const getAdminFinance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ environment, period: z.enum(FINANCE_PERIODS).default("30d") }))
  .handler(async ({ data, context }) => {
    const db = await requireFinanceAdmin(context.userId);
    const [restaurants, accounts] = await Promise.all([
      db.from("restaurants").select("id, name").order("name"),
      db.from("restaurant_payout_accounts").select("*").eq("environment", data.environment),
    ]);
    if (restaurants.error || accounts.error) throw new Error("Could not load payout accounts");
    const byRestaurant = new Map(accounts.data.map((row) => [row.restaurant_id, row]));

    const [balanceResult, chargesResult] = await Promise.allSettled([
      readBalance(data.environment),
      readOrderCharges(data.environment, periodStartUnix(data.period, Date.now())),
    ]);

    let platform: Awaited<ReturnType<typeof readBalance>> | null = null;
    let platformError: string | null = null;
    if (balanceResult.status === "fulfilled") {
      platform = balanceResult.value;
    } else {
      console.error("Platform balance read failed:", getStripeErrorMessage(balanceResult.reason));
      platformError = "The payment provider couldn't share 3onShift's balance right now.";
    }

    let charges: Awaited<ReturnType<typeof readOrderCharges>> = [];
    let chargesError: string | null = null;
    if (chargesResult.status === "fulfilled") {
      charges = chargesResult.value;
    } else {
      console.error("Platform charges read failed:", getStripeErrorMessage(chargesResult.reason));
      chargesError = "The payment provider couldn't share order sales and Stripe fees right now.";
    }

    return {
      platform,
      platformError,
      salesSummary: summarizeOrderCharges(charges),
      charges,
      chargesError,
      restaurants: restaurants.data.map((restaurant) => ({
        id: restaurant.id,
        name: restaurant.name,
        ...accountView(byRestaurant.get(restaurant.id) ?? null),
      })),
    };
  });

/** One restaurant's Stripe-reported sales, Stripe fees, and net received for Platform Admins with finance access. */
export const getAdminRestaurantFinance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      environment,
      period: z.enum(FINANCE_PERIODS).default("30d"),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireFinanceAdmin(context.userId);
    try {
      const charges = await readOrderCharges(
        data.environment,
        periodStartUnix(data.period, Date.now()),
        data.restaurantId,
      );
      return {
        salesSummary: summarizeOrderCharges(charges),
        charges,
        error: null as string | null,
      };
    } catch (stripeError) {
      console.error("Admin restaurant finance read failed:", getStripeErrorMessage(stripeError));
      return {
        salesSummary: summarizeOrderCharges([]),
        charges: [] as Awaited<ReturnType<typeof readOrderCharges>>,
        error: "Could not read Stripe transactions right now.",
      };
    }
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
