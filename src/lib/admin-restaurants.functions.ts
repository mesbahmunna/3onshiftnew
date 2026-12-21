import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { setupChecklist } from "@/lib/admin";
import { recordAdminAction, requireAdminAccess, restaurantName } from "@/lib/admin-audit.server";
import { payoutState } from "@/lib/payout-rules";

const restaurantInput = z.object({ restaurantId: z.string().uuid() });

/** Pauses or resumes the AI for several restaurants at once. */
export const adminBulkSetAiPaused = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ restaurantIds: z.array(z.string().uuid()).min(1).max(100), paused: z.boolean() }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const { data: changed, error } = await db
      .from("restaurants")
      .update({ ai_paused: data.paused })
      .in("id", data.restaurantIds)
      .neq("ai_paused", data.paused)
      .select("id, name");
    if (error) throw new Error("The restaurants could not be updated");
    for (const row of changed) {
      await recordAdminAction(db, context.userId, {
        action: "restaurant.update",
        targetType: "restaurant",
        targetId: row.id,
        label: row.name,
        restaurantId: row.id,
        details: { changes: { ai_paused: { from: !data.paused, to: data.paused } } },
      });
    }
    return { changed: changed.length };
  });

/** Generates a one-time magiclink token so a platform admin can log directly into a restaurant portal. */
export const adminLoginAsRestaurant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const { data: roleRows, error: roleError } = await db
      .from("user_roles")
      .select("user_id, role")
      .eq("restaurant_id", data.restaurantId)
      .order("created_at", { ascending: true });
    if (roleError) throw new Error(roleError.message);

    const targetRole = roleRows?.find((r) => r.role === "owner") ?? roleRows?.[0];
    if (!targetRole) {
      throw new Error("No owner or staff user is linked to this restaurant yet.");
    }

    const [{ data: userRes, error: userError }, { data: adminRes, error: adminErr }] =
      await Promise.all([
        db.auth.admin.getUserById(targetRole.user_id),
        db.auth.admin.getUserById(context.userId),
      ]);
    if (userError || !userRes.user?.email) {
      throw new Error(userError?.message ?? "Could not find an email for this restaurant account.");
    }
    if (adminErr || !adminRes.user?.email) {
      throw new Error("Could not verify admin return identity.");
    }

    const { data: linkData, error: linkError } = await db.auth.admin.generateLink({
      type: "magiclink",
      email: userRes.user.email,
    });
    if (linkError || !linkData.properties?.hashed_token) {
      throw new Error(linkError?.message ?? "Could not create a login session for this restaurant.");
    }

    const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    if (!secret) throw new Error("Server signing secret unavailable.");
    const { createHmac } = await import("node:crypto");
    const payload = JSON.stringify({
      adminUserId: context.userId,
      adminEmail: adminRes.user.email,
      exp: Date.now() + 8 * 60 * 60 * 1000,
    });
    const payloadB64 = Buffer.from(payload, "utf8").toString("base64url");
    const sigB64 = createHmac("sha256", secret).update(payloadB64).digest("base64url");
    const adminReturnAssertion = `${payloadB64}.${sigB64}`;

    await recordAdminAction(db, context.userId, {
      action: "restaurant.update",
      targetType: "restaurant",
      targetId: data.restaurantId,
      label: await restaurantName(db, data.restaurantId),
      restaurantId: data.restaurantId,
      details: { loginAs: userRes.user.email },
    });

    return {
      tokenHash: linkData.properties.hashed_token,
      email: userRes.user.email,
      adminReturnAssertion,
    };
  });

/** Verifies the signed return assertion and issues a fresh admin login token to return to /platform. */
export const adminReturnToPlatform = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ assertion: z.string().min(10).max(2048) }))
  .handler(async ({ data }) => {
    const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    if (!secret) throw new Error("Server signing secret unavailable.");
    const parts = data.assertion.split(".");
    if (parts.length !== 2) throw new Error("Invalid return session.");
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) throw new Error("Invalid return session.");

    const { createHmac, timingSafeEqual } = await import("node:crypto");
    const expectedSig = createHmac("sha256", secret).update(payloadB64).digest();
    const actualSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== actualSig.length || !timingSafeEqual(expectedSig, actualSig)) {
      throw new Error("Invalid return signature.");
    }

    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      adminUserId?: string;
      adminEmail?: string;
      exp?: number;
    };
    if (!parsed.adminUserId || !parsed.adminEmail || !parsed.exp || Date.now() > parsed.exp) {
      throw new Error("Admin return session expired. Please sign in again.");
    }

    const { db } = await requireAdminAccess(parsed.adminUserId);
    const { data: linkData, error: linkError } = await db.auth.admin.generateLink({
      type: "magiclink",
      email: parsed.adminEmail,
    });
    if (linkError || !linkData.properties?.hashed_token) {
      throw new Error(linkError?.message ?? "Could not restore admin session.");
    }

    return {
      tokenHash: linkData.properties.hashed_token,
      email: parsed.adminEmail,
    };
  });

/** Setup health, payout status, seating areas and special dates for one restaurant. */
export const getAdminRestaurantExtras = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const id = data.restaurantId;
    const today = new Date().toISOString().slice(0, 10);
    const [{ data: restaurant }, stats, payouts, areas, dates, { data: ghl }] = await Promise.all([
      db
        .from("restaurants")
        .select("address_line1, suburb, phone_number, is_live")
        .eq("id", id)
        .maybeSingle(),
      db.rpc("admin_restaurant_stats"),
      db.from("restaurant_payout_accounts").select("*").eq("restaurant_id", id),
      db.from("seating_areas").select("*").eq("restaurant_id", id).order("name"),
      db
        .from("reservation_special_dates")
        .select("*")
        .eq("restaurant_id", id)
        .gte("date", today)
        .order("date"),
      db
        .from("restaurant_ghl_integrations")
        .select("enabled, api_key_prefix")
        .eq("restaurant_id", id)
        .maybeSingle(),
    ]);
    if (!restaurant || stats.error) throw new Error("Could not load this restaurant");
    const facts = stats.data.find((row) => row.restaurant_id === id);
    const hasGhl = Boolean(ghl?.enabled && ghl?.api_key_prefix);
    return {
      checklist: setupChecklist({
        hasDetails: Boolean(restaurant.address_line1.trim() && restaurant.suburb.trim()),
        hoursDays: facts?.hours_days ?? 0,
        menuItems: facts?.menu_items ?? 0,
        hasNumber: Boolean(restaurant.phone_number),
        hasGhl,
        hadPhoneCall: Boolean(facts?.first_phone_call_at),
        isLive: restaurant.is_live,
      }),
      lastCallAt: facts?.last_call_at ?? null,
      lastOrderAt: facts?.last_order_at ?? null,
      calls7d: facts?.calls_7d ?? 0,
      orders7d: facts?.orders_7d ?? 0,
      payouts: (payouts.data ?? []).map((account) => ({
        environment: account.environment === "live" ? ("live" as const) : ("test" as const),
        state: payoutState({
          detailsSubmitted: account.details_submitted,
          chargesEnabled: account.charges_enabled,
          payoutsEnabled: account.payouts_enabled,
          requirementsDue: account.requirements_due,
        }),
        requirementsDue: account.requirements_due.length,
        bankLast4: account.bank_last4,
        checkedAt: account.checked_at,
      })),
      areas: areas.data ?? [],
      dates: dates.data ?? [],
    };
  });

export const adminSaveSeatingArea = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    restaurantInput.extend({
      id: z.string().uuid().optional(),
      name: z.string().trim().min(1).max(120),
      capacity: z.number().int().min(1).max(1000),
      active: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const row = {
      restaurant_id: data.restaurantId,
      name: data.name,
      capacity: data.capacity,
      active: data.active,
    };
    const result = data.id
      ? await db
          .from("seating_areas")
          .update(row)
          .eq("id", data.id)
          .eq("restaurant_id", data.restaurantId)
          .select("id")
          .single()
      : await db.from("seating_areas").insert(row).select("id").single();
    if (result.error) throw new Error("The seating area could not be saved");
    await recordAdminAction(db, context.userId, {
      action: "restaurant.seating",
      targetType: "restaurant",
      targetId: data.restaurantId,
      label: await restaurantName(db, data.restaurantId),
      restaurantId: data.restaurantId,
      details: { area: data.name, capacity: data.capacity, active: data.active, added: !data.id },
    });
    return { id: result.data.id };
  });

const time = z
  .string()
  .regex(/^\d{2}:\d{2}$/)
  .nullable();

export const adminSaveSpecialDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    restaurantInput
      .extend({
        date: z.iso.date(),
        label: z.string().trim().max(120),
        is_closed: z.boolean(),
        open_time: time,
        close_time: time,
      })
      .refine(
        (value) =>
          value.is_closed ||
          (value.open_time !== null &&
            value.close_time !== null &&
            value.close_time > value.open_time),
        "Closing time must be after opening time",
      ),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const { restaurantId, ...row } = data;
    const { error } = await db.from("reservation_special_dates").upsert(
      {
        ...row,
        open_time: row.is_closed ? null : row.open_time,
        close_time: row.is_closed ? null : row.close_time,
        restaurant_id: restaurantId,
      },
      { onConflict: "restaurant_id,date" },
    );
    if (error) throw new Error("The special date could not be saved");
    await recordAdminAction(db, context.userId, {
      action: "restaurant.special_date",
      targetType: "restaurant",
      targetId: restaurantId,
      label: await restaurantName(db, restaurantId),
      restaurantId,
      details: {
        date: row.date,
        label: row.label,
        hours: row.is_closed ? "closed" : `${row.open_time}–${row.close_time}`,
      },
    });
    return { saved: true };
  });

export const adminRemoveSpecialDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput.extend({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const { data: removed, error } = await db
      .from("reservation_special_dates")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId)
      .select("date, label")
      .maybeSingle();
    if (error) throw new Error("The special date could not be removed");
    if (removed) {
      await recordAdminAction(db, context.userId, {
        action: "restaurant.special_date_delete",
        targetType: "restaurant",
        targetId: data.restaurantId,
        label: await restaurantName(db, data.restaurantId),
        restaurantId: data.restaurantId,
        details: { date: removed.date, label: removed.label },
      });
    }
    return { removed: true };
  });

/** Adds a copy of another restaurant's whole menu after the target's existing sections. */
export const adminCopyMenu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ fromRestaurantId: z.string().uuid(), toRestaurantId: z.string().uuid() }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    if (data.fromRestaurantId === data.toRestaurantId) {
      throw new Error("Choose a different restaurant to copy from.");
    }
    const [{ data: sections }, { data: items }, { data: existing }] = await Promise.all([
      db.from("menu_sections").select("*").eq("restaurant_id", data.fromRestaurantId),
      db.from("menu_items").select("*").eq("restaurant_id", data.fromRestaurantId),
      db.from("menu_sections").select("position").eq("restaurant_id", data.toRestaurantId),
    ]);
    if (!sections?.length) throw new Error("That restaurant has no menu to copy.");
    const itemIds = (items ?? []).map((item) => item.id);
    const { data: groups } = itemIds.length
      ? await db.from("menu_option_groups").select("*").in("menu_item_id", itemIds)
      : { data: [] };
    const groupIds = (groups ?? []).map((group) => group.id);
    const { data: options } = groupIds.length
      ? await db.from("menu_options").select("*").in("option_group_id", groupIds)
      : { data: [] };

    const offset = Math.max(-1, ...(existing ?? []).map((row) => row.position)) + 1;
    const sectionIds = new Map(sections.map((row) => [row.id, crypto.randomUUID()]));
    const newItemIds = new Map((items ?? []).map((row) => [row.id, crypto.randomUUID()]));
    const newGroupIds = new Map((groups ?? []).map((row) => [row.id, crypto.randomUUID()]));
    const now = new Date().toISOString();

    const inserted = await db.from("menu_sections").insert(
      sections.map((row) => ({
        id: sectionIds.get(row.id)!,
        restaurant_id: data.toRestaurantId,
        name: row.name,
        position: row.position + offset,
      })),
    );
    if (inserted.error) throw new Error("The menu could not be copied");
    // Later steps undo the new sections on failure; items and options go with them.
    const undo = async () => {
      await db
        .from("menu_sections")
        .delete()
        .in("id", [...sectionIds.values()]);
    };
    if (items?.length) {
      const result = await db.from("menu_items").insert(
        items.map(({ id, created_at: _c, updated_at: _u, ...row }) => ({
          ...row,
          id: newItemIds.get(id)!,
          restaurant_id: data.toRestaurantId,
          section_id: sectionIds.get(row.section_id)!,
          created_at: now,
        })),
      );
      if (result.error) {
        await undo();
        throw new Error("The menu items could not be copied");
      }
    }
    if (groups?.length) {
      const result = await db.from("menu_option_groups").insert(
        groups.map(({ id, created_at: _c, ...row }) => ({
          ...row,
          id: newGroupIds.get(id)!,
          menu_item_id: newItemIds.get(row.menu_item_id)!,
        })),
      );
      if (result.error) {
        await undo();
        throw new Error("The menu options could not be copied");
      }
    }
    if (options?.length) {
      const result = await db.from("menu_options").insert(
        options.map(({ id: _id, created_at: _c, ...row }) => ({
          ...row,
          option_group_id: newGroupIds.get(row.option_group_id)!,
        })),
      );
      if (result.error) {
        await undo();
        throw new Error("The menu options could not be copied");
      }
    }
    await recordAdminAction(db, context.userId, {
      action: "menu.copy",
      targetType: "restaurant",
      targetId: data.toRestaurantId,
      label: await restaurantName(db, data.toRestaurantId),
      restaurantId: data.toRestaurantId,
      details: {
        from: await restaurantName(db, data.fromRestaurantId),
        sections: sections.length,
        items: items?.length ?? 0,
      },
    });
    return { sections: sections.length, items: items?.length ?? 0 };
  });
