// Server-only storage and reads for per-country website plan pricing.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { AdminDb } from "@/lib/admin-audit.server";
import {
  type RegionalAdminPriceRow,
  type RegionalPlanOverride,
  type RegionalPricingOverrides,
  type RegionCode,
  buildAdminRegionalPriceRows,
  getRegionByCode,
  parseRegionCode,
  validateRegionalPlanPriceInput,
} from "@/lib/regions";
import { type StripeEnv } from "@/lib/stripe.server";
import { buildPaymentsEnv, readPlans } from "@/lib/subscriptions.server";

type RawRegionalPriceRow = {
  region_code: string;
  currency: string;
  starter_cents: number;
  growth_cents: number;
  complete_cents: number;
  tax_label: string;
};

type DynamicDbClient = {
  from: (table: string) => {
    select: (columns: string) => Promise<{ data: RawRegionalPriceRow[] | null; error: { code?: string; message?: string } | null }>;
    upsert: (
      values: Record<string, unknown>,
      options?: { onConflict?: string },
    ) => Promise<{ error: { code?: string; message?: string } | null }>;
  };
};

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.includes("regional_plan_prices"))
  );
}

/**
 * Reads saved per-country plan prices with graceful fallback to default REGIONS prices
 * if the regional_plan_prices table has not been created yet.
 */
export async function readRegionalPricingOverrides(
  env?: StripeEnv,
): Promise<{ overrides: RegionalPricingOverrides; tableReady: boolean }> {
  const overrides: RegionalPricingOverrides = {};
  let tableReady = true;

  try {
    const client = supabaseAdmin as unknown as DynamicDbClient;
    const { data, error } = await client
      .from("regional_plan_prices")
      .select("region_code, currency, starter_cents, growth_cents, complete_cents, tax_label");

    if (error) {
      if (isMissingTableError(error)) {
        tableReady = false;
      }
    } else if (Array.isArray(data)) {
      for (const row of data) {
        const code = parseRegionCode(row.region_code);
        if (!code) continue;
        const checked = validateRegionalPlanPriceInput({
          regionCode: code,
          starterCents: row.starter_cents,
          growthCents: row.growth_cents,
          completeCents: row.complete_cents,
          taxLabel: row.tax_label,
        });
        if (checked.ok) {
          overrides[code] = {
            starterCents: checked.value.starterCents,
            growthCents: checked.value.growthCents,
            completeCents: checked.value.completeCents,
            taxLabel: checked.value.taxLabel,
          };
        }
      }
    }
  } catch {
    tableReady = false;
  }

  // Always keep Australia aligned with live subscription_plan_prices when not separately customized.
  if (!overrides.au) {
    try {
      const targetEnv = env ?? buildPaymentsEnv() ?? "live";
      const auPlans = await readPlans(targetEnv);
      const byId = new Map(auPlans.map((p) => [p.id, p.monthlyCents]));
      const starterCents = byId.get("starter");
      const growthCents = byId.get("growth");
      const completeCents = byId.get("complete");
      if (starterCents && growthCents && completeCents) {
        overrides.au = {
          starterCents,
          growthCents,
          completeCents,
          taxLabel: getRegionByCode("au").taxLabel,
        };
      }
    } catch {
      // Keep REGIONS default for AU when offline.
    }
  }

  return { overrides, tableReady };
}

export async function readAdminRegionalPriceRows(
  env: StripeEnv,
): Promise<{ rows: RegionalAdminPriceRow[]; tableReady: boolean }> {
  const { overrides, tableReady } = await readRegionalPricingOverrides(env);
  return { rows: buildAdminRegionalPriceRows(overrides), tableReady };
}

export async function saveRegionalPlanPrices(
  db: AdminDb,
  env: StripeEnv,
  input: {
    regionCode: RegionCode;
    starterCents: number;
    growthCents: number;
    completeCents: number;
    taxLabel: string;
  },
  actorId: string,
): Promise<{ ok: true; syncedStripe: boolean } | { error: string }> {
  const checked = validateRegionalPlanPriceInput(input);
  if (!checked.ok) return { error: checked.error };

  const region = getRegionByCode(checked.value.regionCode);

  // Keep public AU pricing table aligned cleanly without contacting Stripe.
  if (checked.value.regionCode === "au") {
    await db
      .from("subscription_plan_prices")
      .update({
        starter_cents: checked.value.starterCents,
        growth_cents: checked.value.growthCents,
        complete_cents: checked.value.completeCents,
        updated_by: actorId,
      })
      .eq("environment", env);
  }

  const client = db as unknown as DynamicDbClient;
  const { error } = await client.from("regional_plan_prices").upsert(
    {
      region_code: checked.value.regionCode,
      currency: region.currency,
      starter_cents: checked.value.starterCents,
      growth_cents: checked.value.growthCents,
      complete_cents: checked.value.completeCents,
      tax_label: checked.value.taxLabel,
      updated_by: actorId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "region_code" },
  );

  if (error) {
    if (isMissingTableError(error)) {
      return {
        error: "Could not save country prices because regional_plan_prices table is missing.",
      };
    }
    return { error: error.message ?? "Could not save country prices." };
  }

  return { ok: true, syncedStripe: false };
}

export type { RegionalPlanOverride };
