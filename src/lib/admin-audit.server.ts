// Admin access checks and the admin history record. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  type AdminAction,
  type AdminCapability,
  type AdminLevel,
  adminCan,
  parseAdminLevel,
} from "@/lib/admin";

export type AdminDb = SupabaseClient<Database>;
export type AdminAccess = { db: AdminDb; level: AdminLevel; userId: string };

async function adminDb(): Promise<AdminDb> {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

/** The signed-in user's admin level, or null when they are not an admin. */
export async function readAdminLevel(userId: string): Promise<AdminLevel | null> {
  const db = await adminDb();
  const { data } = await db
    .from("platform_admins")
    .select("level")
    .eq("user_id", userId)
    .maybeSingle();
  return data ? (parseAdminLevel(data.level) ?? "support") : null;
}

/** Throws unless the user is an admin whose level allows the capability; returns the service client. */
export async function requireAdminAccess(
  userId: string,
  capability: AdminCapability = "support",
): Promise<AdminAccess> {
  const level = await readAdminLevel(userId);
  if (!level) throw new Error("Platform admin access required");
  if (!adminCan(level, capability)) throw new Error("Only a full admin can do this.");
  return { db: await adminDb(), level, userId };
}

export type AdminAuditEntry = {
  action: AdminAction;
  targetType: "restaurant" | "user" | "number" | "order" | "reservation" | "callback" | "platform";
  targetId?: string | null;
  label?: string | null;
  restaurantId?: string | null;
  details?: Record<string, unknown>;
};

/**
 * Writes one line of admin history after a change has been saved.
 * A failed write is logged and never undoes or hides the change itself.
 */
export async function recordAdminAction(db: AdminDb, actorId: string, entry: AdminAuditEntry) {
  const { error } = await db.from("admin_audit_log").insert({
    actor_id: actorId,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId ?? null,
    target_label: entry.label ?? "",
    restaurant_id: entry.restaurantId ?? null,
    details: (entry.details ?? {}) as { [key: string]: Json },
  });
  if (error) console.error("Admin history write failed:", entry.action, error.message);
}

export async function restaurantName(db: AdminDb, restaurantId: string): Promise<string> {
  const { data } = await db.from("restaurants").select("name").eq("id", restaurantId).maybeSingle();
  return data?.name ?? "Restaurant";
}

export async function userEmail(db: AdminDb, userId: string): Promise<string> {
  const { data } = await db.auth.admin.getUserById(userId);
  return data.user?.email ?? "User";
}
