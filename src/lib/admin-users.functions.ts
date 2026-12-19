import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  recordAdminAction,
  requireAdminAccess,
  restaurantName,
  userEmail,
} from "@/lib/admin-audit.server";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";

/** Emails the user a link to set a new password on the published site. */
export const adminSendPasswordReset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), origin: z.string().max(200) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    // Owners must land on a valid public HTTPS site, never on an unverified address.
    const clean = data.origin.trim().replace(/\/+$/, "");
    const published = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(clean);
    const origin = published ? clean : PHONE_PUBLIC_ORIGIN;
    const email = await userEmail(db, data.userId);
    if (!email.includes("@")) throw new Error("This user has no email address.");
    const { error } = await db.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/reset-password`,
    });
    if (error) {
      console.error("Admin password reset failed:", error.message);
      throw new Error("The reset email could not be sent. Try again in a minute.");
    }
    await recordAdminAction(db, context.userId, {
      action: "user.reset_sent",
      targetType: "user",
      targetId: data.userId,
      label: email,
    });
    return { sent: true };
  });

/** Makes one user the owner of a restaurant; its previous owners become staff. */
export const adminTransferOwnership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid(), toUserId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const { data: roles, error } = await db
      .from("user_roles")
      .select("id, user_id, role")
      .eq("restaurant_id", data.restaurantId);
    if (error) throw new Error("Could not read the restaurant's team");
    const previousOwners = roles.filter(
      (row) => row.role === "owner" && row.user_id !== data.toUserId,
    );
    const target = roles.find((row) => row.user_id === data.toUserId);
    if (target?.role === "owner" && previousOwners.length === 0) {
      throw new Error("This user is already the only owner.");
    }
    // The new owner is saved first, so the restaurant is never left without an owner.
    const saved = target
      ? await db.from("user_roles").update({ role: "owner" }).eq("id", target.id)
      : await db
          .from("user_roles")
          .insert({ restaurant_id: data.restaurantId, user_id: data.toUserId, role: "owner" });
    if (saved.error) throw new Error("The new owner could not be saved");
    if (previousOwners.length) {
      const demoted = await db
        .from("user_roles")
        .update({ role: "staff" })
        .in(
          "id",
          previousOwners.map((row) => row.id),
        );
      if (demoted.error)
        throw new Error("The new owner was added, but the previous owner is still an owner");
    }
    const previous = await Promise.all(previousOwners.map((row) => userEmail(db, row.user_id)));
    await recordAdminAction(db, context.userId, {
      action: "user.ownership",
      targetType: "user",
      targetId: data.toUserId,
      label: await userEmail(db, data.toUserId),
      restaurantId: data.restaurantId,
      details: {
        restaurant: await restaurantName(db, data.restaurantId),
        previousOwner: previous.join(", "),
      },
    });
    return { moved: true };
  });
