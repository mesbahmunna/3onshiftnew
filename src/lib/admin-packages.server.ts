// Admin account provisioning and package management (no Stripe software billing). Server only.
import { randomBytes } from "node:crypto";
import type { AdminDb } from "@/lib/admin-audit.server";
import { recordAdminAction } from "@/lib/admin-audit.server";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";
import { readAdminRegionalPriceRows } from "@/lib/regional-pricing.server";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlanId,
  parsePlanId,
} from "@/lib/subscription-rules";
import { readPlans } from "@/lib/subscriptions.server";

const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?";

/** Generates a 16-character temporary password without ambiguous characters. */
export function generateTemporaryPassword(length = 16): string {
  const bytes = randomBytes(length * 2);
  let out = "";
  for (let i = 0; i < bytes.length && out.length < length; i++) {
    out += PASSWORD_ALPHABET[bytes[i]! % PASSWORD_ALPHABET.length];
  }
  return out;
}

export function buildRestaurantSlug(name: string): string {
  const baseSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "restaurant";
  return `${baseSlug}-${randomBytes(3).toString("hex")}`;
}

export function resolvePublicSignInUrl(origin?: string | null): string {
  const clean = (origin ?? "").trim().replace(/\/+$/, "");
  const safeBase =
    clean && /^https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|[a-z0-9.-]+\.[a-z]{2,})$/i.test(clean)
      ? clean
      : PHONE_PUBLIC_ORIGIN;
  return `${safeBase}/auth`;
}

async function listAllAuthUsers(db: AdminDb) {
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const res = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (res.error) throw new Error("Could not look up existing accounts.");
    const batch = res.data?.users ?? [];
    all.push(...batch);
    if (batch.length < 200) break;
  }
  return all;
}

async function findAuthUserByEmail(db: AdminDb, rawEmail: string) {
  const target = rawEmail.trim().toLowerCase();
  const users = await listAllAuthUsers(db);
  return users.find((u) => (u.email ?? "").trim().toLowerCase() === target) ?? null;
}

export type ProvisionAccountResult =
  | {
      ok: true;
      restaurantId: string;
      restaurantName: string;
      ownerUserId: string;
      ownerEmail: string;
      packageId: SubscriptionPlanId;
      signInUrl: string;
      existingAccount: boolean;
      temporaryPassword: string | null;
    }
  | {
      ok: false;
      error: string;
      partialStage?: "account_ready";
      ownerUserId?: string;
    };

/**
 * Full-admin single flow to create or reuse an owner account, create a restaurant,
 * link ownership, save its package, and issue a one-time temporary password for new accounts.
 * Existing email addresses are reused safely without overwriting their passwords.
 */
export async function provisionRestaurantAccount(
  db: AdminDb,
  actorId: string,
  input: {
    restaurantName: string;
    ownerName: string;
    ownerEmail: string;
    notificationEmail: string;
    packageId: SubscriptionPlanId;
    origin?: string | null | undefined;
  },
): Promise<ProvisionAccountResult> {
  const ownerEmail = input.ownerEmail.trim().toLowerCase();
  const ownerName = input.ownerName.trim();
  const restaurantName = input.restaurantName.trim();
  const notificationEmail = input.notificationEmail.trim().toLowerCase();

  let existingUser = await findAuthUserByEmail(db, ownerEmail);
  let ownerUserId: string;
  let existingAccount = false;
  let temporaryPassword: string | null = null;

  if (existingUser) {
    ownerUserId = existingUser.id;
    existingAccount = true;
    const { data: existingProfile } = await db
      .from("profiles")
      .select("id")
      .eq("id", ownerUserId)
      .maybeSingle();
    if (!existingProfile) {
      await db.from("profiles").insert({ id: ownerUserId, display_name: ownerName });
    }
  } else {
    temporaryPassword = generateTemporaryPassword();
    const created = await db.auth.admin.createUser({
      email: ownerEmail,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: { display_name: ownerName },
    });
    if (created.error || !created.data.user) {
      // Handle race condition cleanly if the email appeared concurrently.
      const raced = await findAuthUserByEmail(db, ownerEmail);
      if (!raced) {
        return {
          ok: false,
          error: created.error?.message ?? "Could not create the owner login account.",
        };
      }
      existingUser = raced;
      ownerUserId = raced.id;
      existingAccount = true;
      temporaryPassword = null;
    } else {
      ownerUserId = created.data.user.id;
      const { error: profileError } = await db
        .from("profiles")
        .upsert({ id: ownerUserId, display_name: ownerName });
      if (profileError) {
        return {
          ok: false,
          error: `Owner login created (${ownerEmail}), but profile setup failed: ${profileError.message}. Retry with the same email to finish.`,
          partialStage: "account_ready",
          ownerUserId,
        };
      }
      const { error: reqError } = await db.from("owner_password_requirements").upsert(
        {
          user_id: ownerUserId,
          must_change_password: true,
          created_by: actorId,
          cleared_at: null,
        },
        { onConflict: "user_id" },
      );
      if (reqError) {
        return {
          ok: false,
          error: `Owner login created (${ownerEmail}), but password-change guard could not be saved: ${reqError.message}. Use Send password reset email or retry.`,
          partialStage: "account_ready",
          ownerUserId,
        };
      }
      await recordAdminAction(db, actorId, {
        action: "user.temp_password",
        targetType: "user",
        targetId: ownerUserId,
        label: ownerEmail,
        details: { must_change_password: true },
      });
    }
  }

  const { data: restaurant, error: restError } = await db
    .from("restaurants")
    .insert({
      name: restaurantName,
      notification_email: notificationEmail,
      slug: buildRestaurantSlug(restaurantName),
      created_by: ownerUserId,
      package: input.packageId,
    })
    .select("*")
    .single();

  if (restError || !restaurant) {
    return {
      ok: false,
      error: existingAccount
        ? `Matched existing account ${ownerEmail}, but creating the restaurant failed: ${restError?.message ?? "unknown error"}. Safe to retry.`
        : `Created owner account ${ownerEmail}, but creating the restaurant failed: ${restError?.message ?? "unknown error"}. Retry with the same email (it will reuse the account) and use Password reset if you need a fresh login link.`,
      partialStage: "account_ready",
      ownerUserId,
    };
  }

  const { error: roleError } = await db.from("user_roles").insert({
    restaurant_id: restaurant.id,
    user_id: ownerUserId,
    role: "owner",
  });

  if (roleError) {
    await db.from("restaurants").delete().eq("id", restaurant.id);
    return {
      ok: false,
      error: `Could not connect ${ownerEmail} as owner (${roleError.message}). Rolled back the restaurant row so you can retry safely.`,
      partialStage: "account_ready",
      ownerUserId,
    };
  }

  await recordAdminAction(db, actorId, {
    action: "restaurant.create",
    targetType: "restaurant",
    targetId: restaurant.id,
    label: restaurant.name,
    restaurantId: restaurant.id,
    details: {
      owner: ownerEmail,
      package: input.packageId,
      existing_account: existingAccount,
    },
  });

  return {
    ok: true,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    ownerUserId,
    ownerEmail,
    packageId: input.packageId,
    signInUrl: resolvePublicSignInUrl(input.origin),
    existingAccount,
    temporaryPassword,
  };
}

export async function assignRestaurantPackage(
  db: AdminDb,
  actorId: string,
  restaurantId: string,
  packageId: SubscriptionPlanId | null,
) {
  const { data: before, error: readErr } = await db
    .from("restaurants")
    .select("id, name, package")
    .eq("id", restaurantId)
    .maybeSingle();
  if (readErr || !before) throw new Error("Restaurant not found.");

  const { error } = await db
    .from("restaurants")
    .update({ package: packageId })
    .eq("id", restaurantId);
  if (error) throw new Error("Could not update package.");

  if (before.package !== packageId) {
    await recordAdminAction(db, actorId, {
      action: "restaurant.package",
      targetType: "restaurant",
      targetId: restaurantId,
      label: before.name,
      restaurantId,
      details: {
        from: before.package ?? null,
        to: packageId,
      },
    });
  }
  return { ok: true as const };
}

export async function readAdminPackagesOverview(db: AdminDb) {
  const [
    { data: restaurants, error: restErr },
    { data: roles },
    { data: profiles },
    usersRes,
    auPlans,
    regional,
  ] = await Promise.all([
    db
      .from("restaurants")
      .select("id, name, suburb, state, slug, package, is_live, ai_paused, onboarding_step, created_at, created_by")
      .order("created_at", { ascending: false }),
    db.from("user_roles").select("restaurant_id, user_id, role"),
    db.from("profiles").select("id, display_name"),
    listAllAuthUsers(db),
    readPlans("live"),
    readAdminRegionalPriceRows("live"),
  ]);
  if (restErr) throw new Error("Could not load restaurants");

  const emailById = new Map(usersRes.map((u) => [u.id, u.email ?? ""]));
  const nameById = new Map((profiles ?? []).map((p) => [p.id, p.display_name ?? ""]));

  const byPlan: Record<SubscriptionPlanId, number> = { starter: 0, growth: 0, complete: 0 };
  let unassigned = 0;

  const rows = (restaurants ?? []).map((r) => {
    const ownerRole =
      roles?.find((role) => role.restaurant_id === r.id && role.role === "owner") ??
      roles?.find((role) => role.restaurant_id === r.id);
    const ownerId = ownerRole?.user_id ?? r.created_by;
    const pkg = parsePlanId(r.package);
    if (pkg) byPlan[pkg] += 1;
    else unassigned += 1;

    return {
      id: r.id,
      name: r.name,
      suburb: r.suburb,
      state: r.state,
      slug: r.slug,
      packageId: pkg,
      isLive: r.is_live,
      aiPaused: r.ai_paused,
      onboardingStep: r.onboarding_step,
      ownerEmail: emailById.get(ownerId) ?? "",
      ownerName: nameById.get(ownerId) ?? "",
      createdAt: r.created_at,
    };
  });

  return {
    summary: {
      total: rows.length,
      byPlan,
      unassigned,
    },
    plans: auPlans.map((p) => ({ id: p.id, name: p.name, monthlyCents: p.monthlyCents })),
    planOrder: SUBSCRIPTION_PLANS.map((p) => p.id),
    restaurants: rows,
    regionalPlans: regional.rows,
    regionalTableReady: regional.tableReady,
  };
}
