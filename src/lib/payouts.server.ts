// Stripe Connect Express onboarding for restaurants. Guest checkout does not use this yet.
import type Stripe from "stripe";
import type { Database } from "@/integrations/supabase/types";
import { type StripeEnv, resolveStripeClient } from "./stripe.server";

export type PayoutRow = Database["public"]["Tables"]["restaurant_payout_accounts"]["Row"];

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

function bankLast4(account: Stripe.Account): string | null {
  const first = account.external_accounts?.data[0];
  return first && "last4" in first ? first.last4 : null;
}

function accountFields(account: Stripe.Account) {
  const due = new Set([
    ...(account.requirements?.currently_due ?? []),
    ...(account.requirements?.past_due ?? []),
  ]);
  return {
    details_submitted: account.details_submitted,
    charges_enabled: account.charges_enabled,
    payouts_enabled: account.payouts_enabled,
    requirements_due: [...due],
    disabled_reason: account.requirements?.disabled_reason ?? null,
    bank_last4: bankLast4(account),
    checked_at: new Date().toISOString(),
  };
}

/** Reads the account from Stripe and saves what it reports. */
export async function syncPayoutAccount(env: StripeEnv, row: PayoutRow): Promise<PayoutRow> {
  const stripe = await resolveStripeClient(env);
  const account = await stripe.accounts.retrieve(row.stripe_account_id);
  const { data, error } = await (
    await admin()
  )
    .from("restaurant_payout_accounts")
    .update(accountFields(account))
    .eq("id", row.id)
    .select("*")
    .single();
  if (error) throw new Error("Could not save the payout status");
  return data;
}

/** Creates the restaurant's Express account once; a retry returns the same account. */
export async function ensurePayoutAccount(
  env: StripeEnv,
  restaurant: { id: string; name: string },
  email: string | null,
): Promise<PayoutRow> {
  const db = await admin();
  const existing = await db
    .from("restaurant_payout_accounts")
    .select("*")
    .eq("restaurant_id", restaurant.id)
    .eq("environment", env)
    .maybeSingle();
  if (existing.data) return existing.data;

  const stripe = await resolveStripeClient(env);
  const timeBucket = Math.floor(Date.now() / 60_000);
  const baseParams = {
    country: "AU",
    ...(email ? { email } : {}),
    capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
    business_profile: { name: restaurant.name, mcc: "5812" },
    metadata: { restaurant_id: restaurant.id },
  } satisfies Stripe.AccountCreateParams;

  // Prefer controller-based Express accounts (required by managed-risk Connect platforms);
  // fall back to legacy `type: "express"` only if a platform rejects `controller`.
  let account: Stripe.Account;
  try {
    account = await stripe.accounts.create(
      {
        ...baseParams,
        controller: {
          fees: { payer: "application" },
          losses: { payments: "stripe" },
          stripe_dashboard: { type: "express" },
        },
      },
      // The key changes every minute: Stripe replays a saved refusal for a day, so a fixed key
      // kept failing after Connect was switched on. A double click still creates one account.
      { idempotencyKey: `payout-account-${env}-${restaurant.id}-${timeBucket}` },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/controller/i.test(message)) {
      throw error;
    }
    account = await stripe.accounts.create(
      { ...baseParams, type: "express" },
      { idempotencyKey: `payout-account-${env}-${restaurant.id}-${timeBucket}-express` },
    );
  }
  await db.from("restaurant_payout_accounts").upsert(
    {
      restaurant_id: restaurant.id,
      environment: env,
      stripe_account_id: account.id,
      ...accountFields(account),
    },
    { onConflict: "restaurant_id,environment", ignoreDuplicates: true },
  );
  const saved = await db
    .from("restaurant_payout_accounts")
    .select("*")
    .eq("restaurant_id", restaurant.id)
    .eq("environment", env)
    .single();
  if (saved.error) throw new Error("Could not save the payout account");
  // Another request saved its account first: remove the unused one.
  if (saved.data.stripe_account_id !== account.id) {
    await stripe.accounts.del(account.id).catch(() => undefined);
  }
  return saved.data;
}

export async function payoutOnboardingUrl(env: StripeEnv, accountId: string, origin: string) {
  const stripe = await resolveStripeClient(env);
  const link = await stripe.accountLinks.create({
    account: accountId,
    type: "account_onboarding",
    return_url: `${origin}/payout-return?state=done`,
    refresh_url: `${origin}/payout-return?state=expired`,
  });
  return link.url;
}

export async function payoutDashboardUrl(env: StripeEnv, accountId: string) {
  const stripe = await resolveStripeClient(env);
  return (await stripe.accounts.createLoginLink(accountId)).url;
}
