import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { changedFields, parseAdminLevel } from "@/lib/admin";
import { recordAdminAction, requireAdminAccess, userEmail } from "@/lib/admin-audit.server";
import { readBalance } from "@/lib/finance.server";
import { listOwnedNumbers, phoneProviderReady } from "@/lib/twilio.server";

type ConnectionCheck = {
  ok: boolean;
  message: string;
  checkedAt: string;
  lastPassedAt: string | null;
};

function readChecks(value: Json): Record<string, ConnectionCheck> {
  const checks: Record<string, ConnectionCheck> = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return checks;
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) continue;
    checks[key] = {
      ok: raw["ok"] === true,
      message: typeof raw["message"] === "string" ? raw["message"] : "",
      checkedAt: typeof raw["checkedAt"] === "string" ? raw["checkedAt"] : "",
      lastPassedAt: typeof raw["lastPassedAt"] === "string" ? raw["lastPassedAt"] : null,
    };
  }
  return checks;
}

/** Platform settings, last connection test results and the admin list. Any admin may read. */
export const getPlatformSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const [{ data: settings, error }, { data: admins }, { data: recent }] = await Promise.all([
      db.from("platform_settings").select("*").eq("id", true).single(),
      db.from("platform_admins").select("user_id, level, created_at"),
      db
        .from("admin_audit_log")
        .select("actor_id, created_at")
        .order("created_at", { ascending: false })
        .limit(500),
    ]);
    if (error) throw new Error("Could not load platform settings");
    const lastActive = new Map<string, string>();
    for (const row of recent ?? []) {
      if (!lastActive.has(row.actor_id)) lastActive.set(row.actor_id, row.created_at);
    }
    return {
      bannerEnabled: settings.banner_enabled,
      bannerMessage: settings.banner_message,
      sharedInstructions: settings.shared_ai_instructions,
      defaultGreeting: settings.default_greeting ?? "",
      defaultPickupPreparationMinutes: settings.default_pickup_preparation_minutes,
      defaultReservationMaxPartySize: settings.default_reservation_max_party_size,
      defaultReservationCapacity: settings.default_reservation_capacity,
      defaultReservationSlotMinutes: settings.default_reservation_slot_minutes,
      connectionChecks: readChecks(settings.connection_checks),
      admins: await Promise.all(
        (admins ?? []).map(async (row) => ({
          id: row.user_id,
          email: await userEmail(db, row.user_id),
          level: parseAdminLevel(row.level) ?? "support",
          since: row.created_at,
          lastChangeAt: lastActive.get(row.user_id) ?? null,
        })),
      ),
    };
  });

const optionalNumber = (min: number, max: number) => z.number().int().min(min).max(max).nullable();

/** Changes only the shared AI guidance, never restaurant-specific prompts. */
export const saveSharedAiInstructions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ instructions: z.string().trim().max(6000) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId, "platform_settings");
    const { data: before, error: readError } = await db.from("platform_settings")
      .select("shared_ai_instructions").eq("id", true).single();
    if (readError) throw new Error("The shared AI instructions could not be loaded");
    const { error } = await db.from("platform_settings").update({
      shared_ai_instructions: data.instructions,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    }).eq("id", true);
    if (error) throw new Error("The shared AI instructions could not be saved");
    if (before.shared_ai_instructions !== data.instructions) {
      await recordAdminAction(db, context.userId, {
        action: "platform.settings", targetType: "platform", label: "Shared AI instructions",
        details: { changes: changedFields(before, { shared_ai_instructions: data.instructions }) },
      });
    }
    return { saved: true };
  });

/** Saves the owner banner and the starting values for new restaurants. Full admins only. */
export const savePlatformSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({
        bannerEnabled: z.boolean(),
        bannerMessage: z.string().trim().max(300),
        defaultGreeting: z.string().trim().max(500),
        defaultPickupPreparationMinutes: optionalNumber(0, 240),
        defaultReservationMaxPartySize: optionalNumber(1, 100),
        defaultReservationCapacity: optionalNumber(1, 1000),
        defaultReservationSlotMinutes: optionalNumber(15, 360),
      })
      .refine((value) => !value.bannerEnabled || value.bannerMessage.length > 0, {
        message: "Write the banner message before switching it on.",
      }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId, "platform_settings");
    const patch = {
      banner_enabled: data.bannerEnabled,
      banner_message: data.bannerMessage,
      default_greeting: data.defaultGreeting || null,
      default_pickup_preparation_minutes: data.defaultPickupPreparationMinutes,
      default_reservation_max_party_size: data.defaultReservationMaxPartySize,
      default_reservation_capacity: data.defaultReservationCapacity,
      default_reservation_slot_minutes: data.defaultReservationSlotMinutes,
    };
    const { data: before } = await db.from("platform_settings").select("*").eq("id", true).single();
    const { error } = await db
      .from("platform_settings")
      .update({ ...patch, updated_by: context.userId, updated_at: new Date().toISOString() })
      .eq("id", true);
    if (error) throw new Error("The settings could not be saved");
    const changes = changedFields(before ?? {}, patch);
    if (Object.keys(changes).length) {
      await recordAdminAction(db, context.userId, {
        action: "platform.settings",
        targetType: "platform",
        label: "Platform settings",
        details: { changes },
      });
    }
    return { saved: true };
  });

/** Read-only checks that each connected service answers. Nothing is changed at the providers. */
export const runConnectionTests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db, level } = await requireAdminAccess(context.userId);
    const { data: settings } = await db
      .from("platform_settings")
      .select("connection_checks")
      .eq("id", true)
      .single();
    const earlier = readChecks(settings?.connection_checks ?? {});
    const now = new Date().toISOString();
    const results: Record<string, ConnectionCheck> = { ...earlier };
    const record = (key: string, ok: boolean, message: string) => {
      results[key] = {
        ok,
        message,
        checkedAt: now,
        lastPassedAt: ok ? now : (earlier[key]?.lastPassedAt ?? null),
      };
    };

    const provider = phoneProviderReady();
    if (!provider.connected) {
      record("phone", false, "The phone provider is not connected.");
    } else {
      try {
        const numbers = await listOwnedNumbers();
        record(
          "phone",
          provider.signing,
          provider.signing
            ? `Answered with ${numbers.length} number${numbers.length === 1 ? "" : "s"}.`
            : "Answered, but the call signing token is missing, so incoming calls are refused.",
        );
      } catch (error) {
        console.error(
          "Phone connection test failed:",
          error instanceof Error ? error.message : error,
        );
        record("phone", false, "The phone provider did not answer.");
      }
    }
    // Stripe balances are finance data, so only full admins run those checks.
    if (level === "full") {
      for (const env of ["sandbox", "live"] as const) {
        const key = env === "sandbox" ? "stripe_test" : "stripe_live";
        try {
          await readBalance(env);
          record(key, true, "Answered.");
        } catch (error) {
          console.error(
            `Stripe ${env} test failed:`,
            error instanceof Error ? error.message : error,
          );
          record(key, false, "Stripe did not answer for this account.");
        }
      }
    }
    await db
      .from("platform_settings")
      .update({ connection_checks: results as unknown as { [key: string]: Json } })
      .eq("id", true);
    await recordAdminAction(db, context.userId, {
      action: "platform.connection_test",
      targetType: "platform",
      label: "Connections",
      details: Object.fromEntries(
        Object.entries(results)
          .filter(([, check]) => check.checkedAt === now)
          .map(([key, check]) => [key, check.ok ? "passed" : "failed"]),
      ),
    });
    return results;
  });

/** The message shown to every signed-in owner and staff member, or null when it is off. */
export const getPlatformBanner = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const db = (await import("@/integrations/supabase/client.server")).supabaseAdmin;
    const { data } = await db
      .from("platform_settings")
      .select("banner_enabled, banner_message")
      .eq("id", true)
      .maybeSingle();
    return { message: data?.banner_enabled && data.banner_message ? data.banner_message : null };
  });
