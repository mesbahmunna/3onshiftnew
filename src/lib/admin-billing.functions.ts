import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { recordAdminAction, requireAdminAccess } from "@/lib/admin-audit.server";
import {
  assignRestaurantPackage,
  provisionRestaurantAccount,
  readAdminPackagesOverview,
} from "@/lib/admin-packages.server";
import { saveRegionalPlanPrices } from "@/lib/regional-pricing.server";
import { CALL_QUALITIES } from "@/lib/call-quality";
import { getRegionByCode } from "@/lib/regions";

type Result = { ok: true } | { error: string };

/** Restaurants, assigned packages and per-country website prices. Full admins only. */
export const getAdminPackages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await requireAdminAccess(context.userId, "platform_settings");
    return readAdminPackagesOverview(db);
  });

/**
 * Full-admin flow to create (or link existing) owner account + restaurant + package
 * and return one-time sign-in details. Never stores or audits plaintext passwords.
 */
export const adminProvisionRestaurantAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantName: z.string().trim().min(2).max(120),
      ownerName: z.string().trim().min(1).max(100),
      ownerEmail: z.string().trim().email().max(200),
      notificationEmail: z.string().trim().email().max(200),
      packageId: z.enum(["starter", "growth", "complete"]),
      origin: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId, "platform_settings");
    return provisionRestaurantAccount(db, context.userId, data);
  });

/** Assigns or updates a restaurant's package immediately. Full admins only. */
export const adminSetRestaurantPackage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      packageId: z.enum(["starter", "growth", "complete"]).nullable(),
    }),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const { db } = await requireAdminAccess(context.userId, "platform_settings");
    try {
      await assignRestaurantPackage(db, context.userId, data.restaurantId, data.packageId);
      return { ok: true };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Could not update package." };
    }
  });

/** Sets which model and voice a restaurant's phone calls use. Full admins only; owners cannot change it. */
export const adminSetRestaurantCallQuality = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ restaurantId: z.string().uuid(), callQuality: z.enum(CALL_QUALITIES) }),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const { db } = await requireAdminAccess(context.userId, "platform_settings");
    const { data: prior } = await db
      .from("restaurants")
      .select("name, call_quality")
      .eq("id", data.restaurantId)
      .maybeSingle();
    if (!prior) return { error: "Restaurant not found." };
    if (prior.call_quality === data.callQuality) return { ok: true };
    const { error } = await db
      .from("restaurants")
      .update({ call_quality: data.callQuality })
      .eq("id", data.restaurantId);
    if (error) return { error: "Could not update call quality." };
    await recordAdminAction(db, context.userId, {
      action: "restaurant.call_quality",
      targetType: "restaurant",
      targetId: data.restaurantId,
      label: prior.name,
      restaurantId: data.restaurantId,
      details: { from: prior.call_quality, to: data.callQuality },
    });
    return { ok: true };
  });

/** Saves public per-country website prices independently of Stripe. Full admins only. */
export const saveAdminRegionalPlanPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      environment: z.enum(["sandbox", "live"]).default("live"),
      regionCode: z.enum(["au", "nz", "in", "us", "uk", "ca"]),
      starterCents: z.number().int(),
      growthCents: z.number().int(),
      completeCents: z.number().int(),
      taxLabel: z.string().trim().min(1).max(40),
    }),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const { db } = await requireAdminAccess(context.userId, "platform_settings");
    try {
      const result = await saveRegionalPlanPrices(db, data.environment, data, context.userId);
      if ("error" in result) return result;
      const region = getRegionByCode(data.regionCode);
      await recordAdminAction(db, context.userId, {
        action: "platform.regional_plan_prices",
        targetType: "platform",
        label: `${region.name} (${region.currency}) website prices`,
        details: {
          region_code: region.code,
          currency: region.currency,
          starter_cents: data.starterCents,
          growth_cents: data.growthCents,
          complete_cents: data.completeCents,
          tax_label: data.taxLabel,
        },
      });
      return { ok: true };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Could not save country prices." };
    }
  });
