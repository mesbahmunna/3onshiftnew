import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Json } from "@/integrations/supabase/types";
import { changedFields, parseAdminLevel } from "@/lib/admin";
import { recordAdminAction, requireAdminAccess, userEmail } from "@/lib/admin-audit.server";
import { readBalance } from "@/lib/finance.server";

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
      smtpHost: settings.smtp_host ?? "",
      smtpPort: settings.smtp_port ?? 465,
      smtpUser: settings.smtp_user ?? "",
      hasSmtpPassword: Boolean(settings.smtp_pass),
      emailFrom: settings.email_from ?? "",
      billingNotificationEmail: settings.billing_notification_email ?? "",
      hasStripeSandboxKey: Boolean(
        settings.stripe_sandbox_api_key || process.env["STRIPE_SANDBOX_API_KEY"],
      ),
      hasStripeSandboxWebhook: Boolean(
        settings.payments_sandbox_webhook_secret || process.env["PAYMENTS_SANDBOX_WEBHOOK_SECRET"],
      ),
      hasStripeLiveKey: Boolean(settings.stripe_live_api_key || process.env["STRIPE_LIVE_API_KEY"]),
      hasStripeLiveWebhook: Boolean(
        settings.payments_live_webhook_secret || process.env["PAYMENTS_LIVE_WEBHOOK_SECRET"],
      ),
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
    const { data: before, error: readError } = await db
      .from("platform_settings")
      .select("shared_ai_instructions")
      .eq("id", true)
      .single();
    if (readError) throw new Error("The shared AI instructions could not be loaded");
    const { error } = await db
      .from("platform_settings")
      .update({
        shared_ai_instructions: data.instructions,
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", true);
    if (error) throw new Error("The shared AI instructions could not be saved");
    if (before.shared_ai_instructions !== data.instructions) {
      await recordAdminAction(db, context.userId, {
        action: "platform.settings",
        targetType: "platform",
        label: "Shared AI instructions",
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

/** Saves Hostinger/custom SMTP settings for transactional & team alert emails. Full admins only. */
export const saveSmtpSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      smtpHost: z.string().trim().max(200),
      smtpPort: z.number().int().min(1).max(65535),
      smtpUser: z.string().trim().max(200),
      smtpPass: z.string().max(300).optional(),
      clearSmtpPass: z.boolean().optional(),
      emailFrom: z.string().trim().max(200),
      billingNotificationEmail: z.string().trim().max(200),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId, "platform_settings");
    const nextPass = data.smtpPass?.trim() ?? "";
    const patch: Database["public"]["Tables"]["platform_settings"]["Update"] = {
      smtp_host: data.smtpHost,
      smtp_port: data.smtpPort,
      smtp_user: data.smtpUser,
      email_from: data.emailFrom || data.smtpUser,
      billing_notification_email: data.billingNotificationEmail || null,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    };
    if (data.clearSmtpPass) {
      patch.smtp_pass = "";
    } else if (nextPass.length > 0) {
      patch.smtp_pass = nextPass;
    }

    const { error } = await db.from("platform_settings").update(patch).eq("id", true);
    if (error) throw new Error("SMTP settings could not be saved");

    await recordAdminAction(db, context.userId, {
      action: "platform.settings",
      targetType: "platform",
      label: "Email & SMTP",
      details: {
        smtpHost: data.smtpHost,
        smtpPort: data.smtpPort,
        smtpUser: data.smtpUser,
        updatedPassword: nextPass.length > 0,
        clearedPassword: Boolean(data.clearSmtpPass),
      },
    });
    return { saved: true };
  });

/** Sends a live test email via the saved or entered SMTP credentials. Full admins only. */
export const sendTestPlatformEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      recipient: z.string().trim().email("Enter a valid recipient email").max(200),
      smtpHost: z.string().trim().max(200).optional(),
      smtpPort: z.number().int().min(1).max(65535).optional(),
      smtpUser: z.string().trim().max(200).optional(),
      smtpPass: z.string().max(300).optional(),
      emailFrom: z.string().trim().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireAdminAccess(context.userId, "platform_settings");
    const { resolveSmtpConfig, sendRawEmail, verifySmtpConnection } =
      await import("@/lib/email-templates/send-email");
    const saved = await resolveSmtpConfig();
    const host = data.smtpHost?.trim() || saved?.host || "";
    const port = data.smtpPort ?? saved?.port ?? 465;
    const user = data.smtpUser?.trim() || saved?.user || "";
    const pass = data.smtpPass?.trim() || saved?.pass || "";
    const fromAddress = data.emailFrom?.trim() || saved?.fromAddress || user || "info@3onshift.com";

    if (!host || !user || !pass) {
      throw new Error("Enter SMTP host, email address, and password before sending a test email.");
    }

    const smtpOverride = { host, port, user, pass, fromAddress };
    await verifySmtpConnection(smtpOverride);
    const res = await sendRawEmail({
      to: data.recipient,
      subject: "3onShift SMTP email test",
      text: `Success! Emails from 3onShift via ${host}:${port} (${user}) are working.`,
      html: `<p><strong>Success!</strong> Emails from 3onShift via <code>${host}:${port}</code> (<code>${user}</code>) are working.</p>`,
      smtpOverride,
    });
    return { sent: true, messageId: res.id ?? null };
  });

/** Saves Stripe Sandbox / Live secret keys and webhook signing secrets. Full admins only. */
export const saveStripeSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      stripeSandboxApiKey: z.string().trim().max(300).optional(),
      paymentsSandboxWebhookSecret: z.string().trim().max(300).optional(),
      stripeLiveApiKey: z.string().trim().max(300).optional(),
      paymentsLiveWebhookSecret: z.string().trim().max(300).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId, "finance");
    const patch: Database["public"]["Tables"]["platform_settings"]["Update"] = {
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    };
    const sandboxKey = data.stripeSandboxApiKey?.trim() ?? "";
    const sandboxWh = data.paymentsSandboxWebhookSecret?.trim() ?? "";
    const liveKey = data.stripeLiveApiKey?.trim() ?? "";
    const liveWh = data.paymentsLiveWebhookSecret?.trim() ?? "";

    if (sandboxKey) {
      if (!sandboxKey.startsWith("sk_test_") && !sandboxKey.startsWith("rk_test_")) {
        throw new Error("Sandbox secret key must start with sk_test_ or rk_test_.");
      }
      patch.stripe_sandbox_api_key = sandboxKey;
    }
    if (sandboxWh) {
      if (!sandboxWh.startsWith("whsec_")) {
        throw new Error("Sandbox webhook secret must start with whsec_.");
      }
      patch.payments_sandbox_webhook_secret = sandboxWh;
    }
    if (liveKey) {
      if (!liveKey.startsWith("sk_live_") && !liveKey.startsWith("rk_live_")) {
        throw new Error("Live secret key must start with sk_live_ or rk_live_.");
      }
      patch.stripe_live_api_key = liveKey;
    }
    if (liveWh) {
      if (!liveWh.startsWith("whsec_")) {
        throw new Error("Live webhook secret must start with whsec_.");
      }
      patch.payments_live_webhook_secret = liveWh;
    }

    const { error } = await db.from("platform_settings").update(patch).eq("id", true);
    if (error) throw new Error("Stripe settings could not be saved");

    await recordAdminAction(db, context.userId, {
      action: "platform.settings",
      targetType: "platform",
      label: "Stripe keys",
      details: {
        updatedSandboxKey: Boolean(sandboxKey),
        updatedSandboxWebhook: Boolean(sandboxWh),
        updatedLiveKey: Boolean(liveKey),
        updatedLiveWebhook: Boolean(liveWh),
      },
    });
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

    // Check configured SMTP or Resend availability.
    try {
      const { resolveSmtpConfig, verifySmtpConnection } =
        await import("@/lib/email-templates/send-email");
      const smtp = await resolveSmtpConfig();
      if (smtp) {
        await verifySmtpConnection(smtp);
        record("email", true, `SMTP answered (${smtp.host}:${smtp.port}).`);
      } else if (process.env["RESEND_API_KEY"]?.trim()) {
        record("email", true, "RESEND_API_KEY is configured.");
      } else {
        record("email", false, "SMTP / Resend is not configured.");
      }
    } catch (error) {
      record(
        "email",
        false,
        error instanceof Error ? error.message.slice(0, 200) : "Email server did not answer.",
      );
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
