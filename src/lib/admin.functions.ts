import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  type AdminCapability,
  canBlockUser,
  canChangeAdminLevel,
  changedFields,
  parseAdminLevel,
  resolveStateTimezone,
  setupChecklist,
} from "@/lib/admin";
import {
  readAdminLevel,
  recordAdminAction,
  requireAdminAccess,
  restaurantName,
  userEmail,
} from "@/lib/admin-audit.server";
import { dateRangeBounds, overviewRange } from "@/lib/admin-overview";
import { payoutState } from "@/lib/payout-rules";
import { availableInventoryNumbers } from "@/lib/phone-inventory";
import { PHONE_PUBLIC_ORIGIN, PHONE_VOICE_PATH } from "@/lib/phone-rules";
import {
  findOwnedNumber,
  listOwnedNumbers,
  phoneProviderReady,
  setNumberVoiceUrl,
} from "@/lib/twilio.server";
import { ECONOMY_CALL_MODEL } from "@/lib/call-quality";
import { isValidVoiceSetting } from "@/lib/voice-config";

const voiceUrl = `${PHONE_PUBLIC_ORIGIN}${PHONE_VOICE_PATH}`;

async function requirePlatformAdmin(userId: string, capability: AdminCapability = "support") {
  return (await requireAdminAccess(userId, capability)).db;
}

export const getIsPlatformAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => Boolean(await readAdminLevel(context.userId)));

/** The signed-in admin's level, or null when they are not an admin. */
export const getAdminAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({ level: await readAdminLevel(context.userId) }));

export const listAdminRestaurants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const [
      { data: restaurants, error },
      { data: roles },
      { data: profiles },
      stats,
      { data: payoutAccounts },
      { data: ghlRows },
      usersRes,
    ] = await Promise.all([
      db.from("restaurants").select("*").order("created_at", { ascending: false }),
      db.from("user_roles").select("restaurant_id, user_id, role"),
      db.from("profiles").select("id, display_name"),
      db.rpc("admin_restaurant_stats"),
      db.from("restaurant_payout_accounts").select("*"),
      db
        .from("restaurant_ghl_integrations")
        .select("restaurant_id, enabled, api_key_prefix, web_widget_id"),
      db.auth.admin.listUsers({ page: 1, perPage: 500 }),
    ]);
    if (error) throw new Error(error.message);
    if (stats.error) throw new Error("Could not load restaurant activity");

    const authEmails = new Map((usersRes.data?.users ?? []).map((u) => [u.id, u.email ?? ""]));
    const profileNames = new Map((profiles ?? []).map((p) => [p.id, p.display_name ?? ""]));
    const statsById = new Map(stats.data.map((row) => [row.restaurant_id, row]));
    const ghlByRestaurantId = new Map((ghlRows ?? []).map((row) => [row.restaurant_id, row]));

    return restaurants.map((r) => {
      const ownerRole =
        roles?.find((role) => role.restaurant_id === r.id && role.role === "owner") ??
        roles?.find((role) => role.restaurant_id === r.id);
      const ownerId = ownerRole?.user_id ?? r.created_by;
      const facts = statsById.get(r.id);
      const ghl = ghlByRestaurantId.get(r.id);
      const ghlConnected = Boolean(ghl?.enabled && ghl?.api_key_prefix);
      // The live payout account decides the status; the test one is shown only when it is all there is.
      const accounts = (payoutAccounts ?? []).filter((row) => row.restaurant_id === r.id);
      const account = accounts.find((row) => row.environment === "live") ?? accounts[0] ?? null;
      const lastActivityAt =
        [facts?.last_call_at ?? null, facts?.last_order_at ?? null]
          .filter((value): value is string => Boolean(value))
          .sort()
          .pop() ?? null;
      return {
        ...r,
        ghlConnected,
        ghlHasWidget: Boolean(ghl?.web_widget_id),
        ownerEmail: authEmails.get(ownerId) ?? "",
        ownerName: profileNames.get(ownerId) ?? "",
        menuCount: facts?.menu_items ?? 0,
        calls7d: facts?.calls_7d ?? 0,
        orders7d: facts?.orders_7d ?? 0,
        lastActivityAt,
        checklist: setupChecklist({
          hasDetails: Boolean(r.address_line1.trim() && r.suburb.trim()),
          hoursDays: facts?.hours_days ?? 0,
          menuItems: facts?.menu_items ?? 0,
          hasNumber: Boolean(r.phone_number),
          hasGhl: ghlConnected,
          hadPhoneCall: Boolean(facts?.first_phone_call_at),
          isLive: r.is_live,
        }),
        payoutState: payoutState(
          account
            ? {
                detailsSubmitted: account.details_submitted,
                chargesEnabled: account.charges_enabled,
                payoutsEnabled: account.payouts_enabled,
                requirementsDue: account.requirements_due,
              }
            : null,
        ),
        payoutIsTest: account ? account.environment !== "live" : false,
      };
    });
  });

export const adminCreateRestaurant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      name: z.string().trim().min(2).max(120),
      notificationEmail: z.string().trim().email().max(200),
      ownerUserId: z.string().uuid(),
      packageId: z.enum(["starter", "growth", "complete"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId, "platform_settings");
    const baseSlug =
      data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48) || "restaurant";
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

    const { data: restaurant, error } = await db
      .from("restaurants")
      .insert({
        name: data.name,
        notification_email: data.notificationEmail,
        slug,
        receptionist_name: "Ella",
        created_by: data.ownerUserId,
        ...(data.packageId ? { package: data.packageId } : {}),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    const { error: roleError } = await db
      .from("user_roles")
      .insert({ restaurant_id: restaurant.id, user_id: data.ownerUserId, role: "owner" });
    if (roleError) throw new Error(roleError.message);

    await recordAdminAction(db, context.userId, {
      action: "restaurant.create",
      targetType: "restaurant",
      targetId: restaurant.id,
      label: restaurant.name,
      restaurantId: restaurant.id,
      details: {
        owner: await userEmail(db, data.ownerUserId),
        ...(data.packageId ? { package: data.packageId } : {}),
      },
    });
    return restaurant;
  });

const adminRestaurantPatch = z.object({
  restaurantId: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  notification_email: z.string().trim().email().max(200).optional(),
  address_line1: z.string().trim().max(500).optional(),
  suburb: z.string().trim().max(120).optional(),
  state: z.enum(["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"]).optional(),
  postcode: z
    .string()
    .trim()
    .regex(/^\d{4}$/)
    .optional()
    .or(z.literal("")),
  timezone: z.string().trim().max(80).optional(),
  description: z.string().trim().max(1500).optional(),
  cuisine_type: z.string().trim().max(120).optional(),
  pickup_enabled: z.boolean().optional(),
  delivery_enabled: z.boolean().optional(),
  reservations_enabled: z.boolean().optional(),
  ai_paused: z.boolean().optional(),
  is_live: z.boolean().optional(),
  onboarding_step: z.number().int().min(1).max(6).optional(),
  receptionist_name: z.string().trim().min(1).max(80).optional(),
  greeting: z.string().trim().max(500).optional(),
  agent_prompt: z.string().trim().max(6000).optional(),
  transfer_phone: z.string().trim().max(30).optional(),
  voice: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .refine(isValidVoiceSetting, "Invalid voice selection")
    .optional(),
  common_questions: z
    .array(z.object({ question: z.string().max(300), answer: z.string().max(1500) }))
    .max(50)
    .optional(),
  allergen_policy: z.string().trim().max(1000).optional(),
  pickup_preparation_minutes: z.number().int().min(0).max(240).optional(),
  pickup_notice_minutes: z.number().int().min(0).max(240).optional(),
  scheduled_pickup: z.boolean().optional(),
  delivery_minimum_cents: z.number().int().min(0).max(1_000_000).optional(),
  delivery_fee_cents: z.number().int().min(0).max(100_000).optional(),
  delivery_eta_minutes: z.number().int().min(0).max(300).optional(),
  reservation_max_party_size: z.number().int().min(1).max(100).optional(),
  reservation_slot_minutes: z.number().int().min(15).max(360).optional(),
  reservation_capacity: z.number().int().min(1).max(1000).optional(),
  reservation_advance_days: z.number().int().min(1).max(365).optional(),
  reservation_min_party_size: z.number().int().min(1).max(100).optional(),
  reservation_notice_minutes: z.number().int().min(0).max(10080).optional(),
  reservation_change_notice_minutes: z.number().int().min(0).max(10080).optional(),
  reservation_requires_approval: z.boolean().optional(),
  reservation_custom_question: z.string().trim().max(300).optional(),
  reservation_question_required: z.boolean().optional(),
  reservation_guest_email_required: z.boolean().optional(),
  reservation_self_service_enabled: z.boolean().optional(),
  reservation_seating_enabled: z.boolean().optional(),
  reservation_color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Enter a valid 6-digit hex colour")
    .optional(),
});

export const adminUpdateRestaurant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(adminRestaurantPatch)
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { restaurantId, ...rawPatch } = data;
    const patch = Object.fromEntries(
      Object.entries(rawPatch).filter(([, value]) => value !== undefined),
    ) as Database["public"]["Tables"]["restaurants"]["Update"];
    if (patch.state && !patch.timezone) {
      patch.timezone = resolveStateTimezone(patch.state);
    }
    const { data: before } = await db
      .from("restaurants")
      .select("*")
      .eq("id", restaurantId)
      .maybeSingle();
    const { data: restaurant, error } = await db
      .from("restaurants")
      .update(patch)
      .eq("id", restaurantId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    const changes = changedFields(before ?? {}, patch);
    if (Object.keys(changes).length) {
      await recordAdminAction(db, context.userId, {
        action: "restaurant.update",
        targetType: "restaurant",
        targetId: restaurant.id,
        label: restaurant.name,
        restaurantId: restaurant.id,
        details: { changes },
      });
    }
    return restaurant;
  });

export const adminDeleteRestaurant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid(), confirmName: z.string().trim() }))
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId, "delete_restaurant");
    const { data: restaurant, error: fetchErr } = await db
      .from("restaurants")
      .select("id, name, phone_number")
      .eq("id", data.restaurantId)
      .single();
    if (fetchErr || !restaurant) throw new Error("Restaurant not found");
    if (restaurant.name.trim().toLowerCase() !== data.confirmName.trim().toLowerCase()) {
      throw new Error("Confirmation name does not match the restaurant name");
    }
    if (restaurant.phone_number) {
      await db
        .from("phone_number_pool")
        .update({ restaurant_id: null, assigned_at: null })
        .eq("restaurant_id", restaurant.id);
    }
    // Recorded audio is removed with the restaurant; the entries themselves go with the delete below.
    const { removeRestaurantRecordings } = await import("@/lib/call-recordings.server");
    await removeRestaurantRecordings(restaurant.id);
    const { error } = await db.from("restaurants").delete().eq("id", restaurant.id);
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: "restaurant.delete",
      targetType: "restaurant",
      targetId: restaurant.id,
      label: restaurant.name,
      restaurantId: restaurant.id,
      details: { releasedNumber: restaurant.phone_number },
    });
    return { deleted: true };
  });

export const getAdminRestaurantDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const id = data.restaurantId;

    const [
      { data: restaurant, error },
      { data: openingHours },
      { data: deliveryAreas },
      { data: sections },
      { data: items },
      { data: roles },
      { data: profiles },
      { data: phoneSetup },
      { data: providerRecord },
      { data: calls },
      { data: orders },
      { data: reservations },
      { data: callbacks },
      { data: ghlRow },
      usersRes,
    ] = await Promise.all([
      db.from("restaurants").select("*").eq("id", id).single(),
      db.from("opening_hours").select("*").eq("restaurant_id", id).order("day_of_week"),
      db.from("delivery_areas").select("*").eq("restaurant_id", id).order("postcode"),
      db.from("menu_sections").select("*").eq("restaurant_id", id).order("position"),
      db.from("menu_items").select("*").eq("restaurant_id", id).order("position"),
      db.from("user_roles").select("*").eq("restaurant_id", id),
      db.from("profiles").select("id, display_name, phone"),
      db.from("phone_setups").select("*").eq("restaurant_id", id).maybeSingle(),
      db.from("phone_provider_records").select("*").eq("restaurant_id", id).maybeSingle(),
      db
        .from("calls")
        .select("*, call_recordings(id, status, duration_seconds, expires_at)")
        .eq("restaurant_id", id)
        .order("started_at", { ascending: false })
        .limit(25),
      db
        .from("orders")
        .select(
          "*, call:calls!orders_call_id_fkey(id, direction, access_source, purpose, summary, transcript, usage_seconds, call_recordings(id, status, duration_seconds, expires_at))",
        )
        .eq("restaurant_id", id)
        .order("created_at", { ascending: false })
        .limit(25),
      db
        .from("reservations")
        .select("*")
        .eq("restaurant_id", id)
        .order("created_at", { ascending: false })
        .limit(25),
      db
        .from("callback_requests")
        .select("*")
        .eq("restaurant_id", id)
        .order("created_at", { ascending: false })
        .limit(25),
      db
        .from("restaurant_ghl_integrations")
        .select("enabled, api_key_prefix, location_id, private_token_prefix")
        .eq("restaurant_id", id)
        .maybeSingle(),
      db.auth.admin.listUsers({ page: 1, perPage: 500 }),
    ]);

    if (error || !restaurant) throw new Error(error?.message ?? "Restaurant not found");

    const itemIds = (items ?? []).map((item) => item.id);
    const { data: groups } = itemIds.length
      ? await db
          .from("menu_option_groups")
          .select("*")
          .in("menu_item_id", itemIds)
          .order("position")
      : { data: [] };
    const groupIds = (groups ?? []).map((group) => group.id);
    const { data: options } = groupIds.length
      ? await db.from("menu_options").select("*").in("option_group_id", groupIds).order("position")
      : { data: [] };

    const authMap = new Map((usersRes.data?.users ?? []).map((u) => [u.id, u.email ?? ""]));
    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

    return {
      restaurant,
      openingHours: openingHours ?? [],
      deliveryAreas: deliveryAreas ?? [],
      menu: {
        sections: sections ?? [],
        items: items ?? [],
        groups: groups ?? [],
        options: options ?? [],
      },
      team: (roles ?? []).map((role) => ({
        ...role,
        email: authMap.get(role.user_id) ?? "",
        displayName: profileMap.get(role.user_id)?.display_name ?? "",
        phone: profileMap.get(role.user_id)?.phone ?? "",
      })),
      phoneSetup,
      providerRecord,
      ghlConnected: Boolean(ghlRow?.enabled && ghlRow?.api_key_prefix),
      ghlRestSyncConfigured: Boolean(ghlRow?.location_id?.trim() && ghlRow?.private_token_prefix),
      calls: calls ?? [],
      orders: orders ?? [],
      reservations: reservations ?? [],
      callbacks: callbacks ?? [],
    };
  });

export const adminSaveOpeningHours = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      hours: z
        .array(
          z.object({
            day_of_week: z.number().int().min(0).max(6),
            is_closed: z.boolean(),
            open_time: z.string().nullable(),
            close_time: z.string().nullable(),
            second_open_time: z.string().nullable(),
            second_close_time: z.string().nullable(),
          }),
        )
        .length(7),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const rows = data.hours.map((row) => ({ ...row, restaurant_id: data.restaurantId }));
    const { data: hours, error } = await db
      .from("opening_hours")
      .upsert(rows, { onConflict: "restaurant_id,day_of_week" })
      .select("*");
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: "restaurant.hours",
      targetType: "restaurant",
      targetId: data.restaurantId,
      label: await restaurantName(db, data.restaurantId),
      restaurantId: data.restaurantId,
      details: { closedDays: data.hours.filter((row) => row.is_closed).length },
    });
    return hours;
  });

export const adminSaveDeliveryAreas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      areas: z
        .array(
          z.object({ postcode: z.string().regex(/^\d{4}$/), suburb: z.string().trim().max(120) }),
        )
        .max(500),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { error: deleteError } = await db
      .from("delivery_areas")
      .delete()
      .eq("restaurant_id", data.restaurantId);
    if (deleteError) throw new Error(deleteError.message);
    const recordAreas = async () =>
      recordAdminAction(db, context.userId, {
        action: "restaurant.delivery_areas",
        targetType: "restaurant",
        targetId: data.restaurantId,
        label: await restaurantName(db, data.restaurantId),
        restaurantId: data.restaurantId,
        details: { areas: data.areas.length },
      });
    if (!data.areas.length) {
      await recordAreas();
      return [];
    }
    const { data: areas, error } = await db
      .from("delivery_areas")
      .insert(data.areas.map((area) => ({ ...area, restaurant_id: data.restaurantId })))
      .select("*");
    if (error) throw new Error(error.message);
    await recordAreas();
    return areas;
  });

export const adminSaveMenuSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid().optional(),
      restaurantId: z.string().uuid(),
      name: z.string().trim().min(1).max(120),
      position: z.number().int().min(0).max(1000),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const query = data.id
      ? db
          .from("menu_sections")
          .update({ name: data.name, position: data.position })
          .eq("id", data.id)
          .eq("restaurant_id", data.restaurantId)
      : db
          .from("menu_sections")
          .insert({ restaurant_id: data.restaurantId, name: data.name, position: data.position });
    const { data: section, error } = await query.select("*").single();
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: "menu.section_save",
      targetType: "restaurant",
      targetId: data.restaurantId,
      label: await restaurantName(db, data.restaurantId),
      restaurantId: data.restaurantId,
      details: { section: section.name, added: !data.id },
    });
    return section;
  });

export const adminDeleteMenuSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { data: removed, error } = await db
      .from("menu_sections")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId)
      .select("name")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (removed) {
      await recordAdminAction(db, context.userId, {
        action: "menu.section_delete",
        targetType: "restaurant",
        targetId: data.restaurantId,
        label: await restaurantName(db, data.restaurantId),
        restaurantId: data.restaurantId,
        details: { section: removed.name },
      });
    }
    return { deleted: true };
  });

export const adminUpdateMenuItemAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      restaurantId: z.string().uuid(),
      available: z.boolean().optional(),
      soldOut: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const patch: { available?: boolean; sold_out?: boolean } = {};
    if (data.available !== undefined) patch.available = data.available;
    if (data.soldOut !== undefined) patch.sold_out = data.soldOut;
    const { data: item, error } = await db
      .from("menu_items")
      .update(patch)
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: "menu.item_availability",
      targetType: "restaurant",
      targetId: data.restaurantId,
      label: await restaurantName(db, data.restaurantId),
      restaurantId: data.restaurantId,
      details: { item: item.name, ...patch },
    });
    return item;
  });

export const adminDeleteMenuItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { data: removed, error } = await db
      .from("menu_items")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId)
      .select("name")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (removed) {
      await recordAdminAction(db, context.userId, {
        action: "menu.item_delete",
        targetType: "restaurant",
        targetId: data.restaurantId,
        label: await restaurantName(db, data.restaurantId),
        restaurantId: data.restaurantId,
        details: { item: removed.name },
      });
    }
    return { deleted: true };
  });

export const adminSaveMenuItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid().optional(),
      restaurantId: z.string().uuid(),
      sectionId: z.string().uuid(),
      name: z.string().trim().min(1).max(160),
      description: z.string().trim().max(1500),
      priceCents: z.number().int().min(0).max(10_000_000),
      available: z.boolean(),
      soldOut: z.boolean(),
      dietaryLabels: z.array(z.string().trim().max(50)).max(20),
      allergenNotes: z.string().trim().max(1500),
      position: z.number().int().min(0).max(1000),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const payload = {
      restaurant_id: data.restaurantId,
      section_id: data.sectionId,
      name: data.name,
      description: data.description,
      price_cents: data.priceCents,
      available: data.available,
      sold_out: data.soldOut,
      dietary_labels: data.dietaryLabels,
      allergen_notes: data.allergenNotes,
      position: data.position,
    };
    const query = data.id
      ? db
          .from("menu_items")
          .update(payload)
          .eq("id", data.id)
          .eq("restaurant_id", data.restaurantId)
      : db.from("menu_items").insert(payload);
    const { data: item, error } = await query.select("*").single();
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: "menu.item_save",
      targetType: "restaurant",
      targetId: data.restaurantId,
      label: await restaurantName(db, data.restaurantId),
      restaurantId: data.restaurantId,
      details: { item: item.name, price_cents: item.price_cents, added: !data.id },
    });
    return item;
  });

export const adminAssignPhoneNumber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ restaurantId: z.string().uuid(), phoneNumber: z.string().regex(/^\+61\d{9}$/) }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const owned = await findOwnedNumber(data.phoneNumber);
    if (!owned || !availableInventoryNumbers([owned], []).length) {
      throw new Error("That number is not an active Australian voice number in Twilio.");
    }
    const { data: existingOwner } = await db
      .from("restaurants")
      .select("id, name")
      .eq("phone_number", data.phoneNumber)
      .neq("id", data.restaurantId)
      .maybeSingle();
    if (existingOwner) {
      throw new Error(`Number is currently assigned to ${existingOwner.name}. Release it first.`);
    }

    const { data: currentRest } = await db
      .from("restaurants")
      .select("id, phone_number")
      .eq("id", data.restaurantId)
      .single();
    if (!currentRest) throw new Error("Restaurant not found");

    if (currentRest.phone_number && currentRest.phone_number !== data.phoneNumber) {
      await db
        .from("phone_number_pool")
        .update({ restaurant_id: null, assigned_at: null })
        .eq("restaurant_id", currentRest.id);
    }

    await db
      .from("phone_number_pool")
      .upsert(
        { phone_number: owned.phone_number, provider_sid: owned.sid, added_by: context.userId },
        { onConflict: "phone_number", ignoreDuplicates: true },
      );

    const now = new Date().toISOString();
    const { data: claimed } = await db
      .from("phone_number_pool")
      .update({ restaurant_id: currentRest.id, assigned_at: now })
      .eq("phone_number", owned.phone_number)
      .or(`restaurant_id.is.null,restaurant_id.eq.${currentRest.id}`)
      .select("id")
      .maybeSingle();
    if (!claimed) throw new Error("Could not reserve number in pool");

    await setNumberVoiceUrl(owned.sid, voiceUrl);

    const { error } = await db
      .from("restaurants")
      .update({ phone_number: owned.phone_number, phone_number_sid: owned.sid })
      .eq("id", currentRest.id);
    if (error) {
      await db
        .from("phone_number_pool")
        .update({ restaurant_id: null, assigned_at: null })
        .eq("id", claimed.id);
      throw new Error(error.message);
    }

    await recordAdminAction(db, context.userId, {
      action: "phone.assign",
      targetType: "number",
      targetId: owned.sid,
      label: owned.phone_number,
      restaurantId: currentRest.id,
      details: {
        restaurant: await restaurantName(db, currentRest.id),
        previousNumber: currentRest.phone_number,
      },
    });
    return { phoneNumber: owned.phone_number };
  });

export const adminReleasePhoneNumber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { data: before } = await db
      .from("restaurants")
      .select("name, phone_number")
      .eq("id", data.restaurantId)
      .maybeSingle();
    await db
      .from("phone_number_pool")
      .update({ restaurant_id: null, assigned_at: null })
      .eq("restaurant_id", data.restaurantId);
    const { error } = await db
      .from("restaurants")
      .update({ phone_number: null, phone_number_sid: null })
      .eq("id", data.restaurantId);
    if (error) throw new Error(error.message);
    if (before?.phone_number) {
      await recordAdminAction(db, context.userId, {
        action: "phone.release",
        targetType: "number",
        label: before.phone_number,
        restaurantId: data.restaurantId,
        details: { restaurant: before.name },
      });
    }
    return { released: true };
  });

export const listAdminUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const [usersRes, { data: profiles }, { data: roles }, { data: admins }, { data: restaurants }] =
      await Promise.all([
        db.auth.admin.listUsers({ page: 1, perPage: 500 }),
        db.from("profiles").select("*"),
        db.from("user_roles").select("*"),
        db.from("platform_admins").select("user_id, level"),
        db.from("restaurants").select("id, name"),
      ]);
    if (usersRes.error) throw new Error(usersRes.error.message);

    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
    const adminLevels = new Map(
      (admins ?? []).map((a) => [a.user_id, parseAdminLevel(a.level) ?? "support"]),
    );
    const restaurantMap = new Map((restaurants ?? []).map((r) => [r.id, r.name]));

    return {
      users: (usersRes.data?.users ?? []).map((u) => {
        const profile = profileMap.get(u.id);
        const memberships = (roles ?? [])
          .filter((r) => r.user_id === u.id)
          .map((r) => ({
            id: r.id,
            restaurantId: r.restaurant_id,
            restaurantName: restaurantMap.get(r.restaurant_id) ?? "Restaurant",
            role: r.role,
          }));
        const bannedUntil = (u as { banned_until?: string | null }).banned_until ?? null;
        return {
          id: u.id,
          email: u.email ?? "",
          displayName: profile?.display_name ?? "",
          phone: profile?.phone ?? "",
          isPlatformAdmin: adminLevels.has(u.id),
          adminLevel: adminLevels.get(u.id) ?? null,
          memberships,
          createdAt: u.created_at,
          emailConfirmed: Boolean(u.email_confirmed_at),
          lastSignInAt: u.last_sign_in_at ?? null,
          disabled: Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now()),
        };
      }),
      restaurants: restaurants ?? [],
    };
  });

export const adminCreateOrInviteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      email: z.string().trim().email().max(200),
      displayName: z.string().trim().min(1).max(100),
      phone: z.string().trim().max(30).optional(),
      restaurantId: z.string().uuid().optional(),
      role: z.enum(["owner", "staff"]).default("owner"),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId, "platform_settings");
    const created = await db.auth.admin.inviteUserByEmail(data.email, {
      data: { display_name: data.displayName },
    });
    if (created.error || !created.data.user) {
      throw new Error(created.error?.message ?? "Could not invite user");
    }
    const userId = created.data.user.id;
    await db
      .from("profiles")
      .upsert({ id: userId, display_name: data.displayName, phone: data.phone || null });
    if (data.restaurantId) {
      await db
        .from("user_roles")
        .upsert(
          { restaurant_id: data.restaurantId, user_id: userId, role: data.role },
          { onConflict: "user_id,restaurant_id" },
        );
    }
    await recordAdminAction(db, context.userId, {
      action: "user.invite",
      targetType: "user",
      targetId: userId,
      label: data.email,
      restaurantId: data.restaurantId ?? null,
      details: data.restaurantId
        ? { restaurant: await restaurantName(db, data.restaurantId), role: data.role }
        : {},
    });
    return { userId };
  });

export const adminUpdateUserProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      userId: z.string().uuid(),
      displayName: z.string().trim().min(1).max(100),
      phone: z.string().trim().max(30),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { error } = await db
      .from("profiles")
      .upsert({ id: data.userId, display_name: data.displayName, phone: data.phone || null });
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: "user.profile",
      targetType: "user",
      targetId: data.userId,
      label: await userEmail(db, data.userId),
      details: { displayName: data.displayName, phone: data.phone },
    });
    return { updated: true };
  });

export const adminSetRestaurantRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      userId: z.string().uuid(),
      restaurantId: z.string().uuid(),
      role: z.enum(["owner", "staff"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { data: existing } = await db
      .from("user_roles")
      .select("id, role")
      .eq("user_id", data.userId)
      .eq("restaurant_id", data.restaurantId)
      .maybeSingle();
    if (existing) {
      const { error } = await db
        .from("user_roles")
        .update({ role: data.role })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await db
        .from("user_roles")
        .insert({ user_id: data.userId, restaurant_id: data.restaurantId, role: data.role });
      if (error) throw new Error(error.message);
    }
    if (existing?.role !== data.role) {
      await recordAdminAction(db, context.userId, {
        action: "user.role_set",
        targetType: "user",
        targetId: data.userId,
        label: await userEmail(db, data.userId),
        restaurantId: data.restaurantId,
        details: {
          restaurant: await restaurantName(db, data.restaurantId),
          from: existing?.role ?? null,
          to: data.role,
        },
      });
    }
    return { saved: true };
  });

export const adminRemoveRestaurantRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { data: removed, error } = await db
      .from("user_roles")
      .delete()
      .eq("user_id", data.userId)
      .eq("restaurant_id", data.restaurantId)
      .select("role");
    if (error) throw new Error(error.message);
    if (removed.length) {
      await recordAdminAction(db, context.userId, {
        action: "user.role_remove",
        targetType: "user",
        targetId: data.userId,
        label: await userEmail(db, data.userId),
        restaurantId: data.restaurantId,
        details: {
          restaurant: await restaurantName(db, data.restaurantId),
          role: removed[0]?.role ?? null,
        },
      });
    }
    return { removed: true };
  });

export const adminSetPlatformAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      userId: z.string().uuid(),
      enabled: z.boolean(),
      level: z.enum(["full", "support"]).default("full"),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId, "manage_admins");
    const { data: admins, error: countErr } = await db
      .from("platform_admins")
      .select("user_id, level");
    if (countErr) throw new Error(countErr.message);

    const current = parseAdminLevel(admins.find((row) => row.user_id === data.userId)?.level);
    const next = data.enabled ? data.level : null;
    const fullCount = admins.filter((row) => row.level === "full").length;
    if (!canChangeAdminLevel(fullCount, current, next)) {
      throw new Error("At least one full admin must remain.");
    }
    if (next) {
      const { error } = await db
        .from("platform_admins")
        .upsert({ user_id: data.userId, level: next }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await db.from("platform_admins").delete().eq("user_id", data.userId);
      if (error) throw new Error(error.message);
    }
    if (current !== next) {
      await recordAdminAction(db, context.userId, {
        action: !next ? "admin.revoke" : current ? "admin.level" : "admin.grant",
        targetType: "user",
        targetId: data.userId,
        label: await userEmail(db, data.userId),
        details: { from: current, to: next },
      });
    }
    return { enabled: data.enabled, level: next };
  });

export const adminToggleUserBan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), disabled: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { db, level } = await requireAdminAccess(context.userId);
    if (data.userId === context.userId && data.disabled) {
      throw new Error("You cannot disable your own account.");
    }
    if (!canBlockUser(level, Boolean(await readAdminLevel(data.userId)))) {
      throw new Error("Only a full admin can block or unblock another admin.");
    }
    const { error } = await db.auth.admin.updateUserById(data.userId, {
      ban_duration: data.disabled ? "876000h" : "none",
    });
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: data.disabled ? "user.block" : "user.unblock",
      targetType: "user",
      targetId: data.userId,
      label: await userEmail(db, data.userId),
    });
    return { disabled: data.disabled };
  });

export const listAdminTwilioInventory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const provider = phoneProviderReady();
    if (!provider.connected) {
      return {
        connected: false,
        expectedVoiceUrl: voiceUrl,
        numbers: [],
        restaurants: [],
        requests: [],
      };
    }
    const usageRange = overviewRange("30d", new Date());
    const [
      owned,
      { data: pool },
      { data: restaurants },
      { data: requests },
      restaurantStats,
      usageStats,
    ] = await Promise.all([
      listOwnedNumbers(),
      db.from("phone_number_pool").select("*"),
      db
        .from("restaurants")
        .select("id, name, phone_number, phone_number_sid, ai_paused")
        .order("name"),
      db
        .from("phone_number_requests")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(50),
      db.rpc("admin_restaurant_stats"),
      db.rpc("admin_overview_stats", {
        _from: usageRange.from.toISOString(),
        _to: usageRange.to.toISOString(),
      }),
    ]);
    const factsById = new Map((restaurantStats.data ?? []).map((row) => [row.restaurant_id, row]));
    const usage = z
      .object({
        restaurants: z.array(
          z.object({
            id: z.string(),
            all_calls: z.coerce.number(),
            usage_seconds: z.coerce.number(),
          }),
        ),
      })
      .safeParse(usageStats.data);
    const usageById = new Map(
      (usage.success ? usage.data.restaurants : []).map((row) => [row.id, row]),
    );

    const restByNumber = new Map(
      (restaurants ?? []).filter((r) => r.phone_number).map((r) => [r.phone_number!, r]),
    );
    const restById = new Map((restaurants ?? []).map((r) => [r.id, r]));
    const poolByNumber = new Map((pool ?? []).map((p) => [p.phone_number, p]));

    return {
      connected: true,
      expectedVoiceUrl: voiceUrl,
      numbers: availableInventoryNumbers(owned, []).map((row) => {
        const rest = restByNumber.get(row.phone_number);
        const poolEntry = poolByNumber.get(row.phone_number);
        const poolRest = poolEntry?.restaurant_id ? restById.get(poolEntry.restaurant_id) : null;
        const facts = rest ? factsById.get(rest.id) : undefined;
        const used = rest ? usageById.get(rest.id) : undefined;
        // Anything here stops a caller getting a useful answer on this number.
        const problems = rest
          ? [
              row.voice_url === voiceUrl
                ? ""
                : "Calls are not reaching 3onShift (wrong call address)",
              facts && facts.menu_items === 0 ? "The restaurant has no menu" : "",
              facts && facts.hours_days === 0 ? "The restaurant has no opening hours" : "",
              rest.ai_paused ? "The AI is paused for this restaurant" : "",
            ].filter(Boolean)
          : [];
        return {
          calls30d: used?.all_calls ?? 0,
          minutes30d: Math.round((used?.usage_seconds ?? 0) / 60),
          lastCallAt: facts?.last_call_at ?? null,
          problems,
          sid: row.sid,
          phoneNumber: row.phone_number,
          friendlyName: row.friendly_name,
          voiceUrl: row.voice_url ?? "",
          webhookSynced: row.voice_url === voiceUrl,
          poolId: poolEntry?.id ?? null,
          enabled: Boolean(poolEntry || rest),
          assignedRestaurantId: rest?.id ?? poolEntry?.restaurant_id ?? null,
          assignedRestaurantName: rest?.name ?? poolRest?.name ?? null,
        };
      }),
      restaurants: (restaurants ?? []).map((r) => ({
        id: r.id,
        name: r.name,
        phoneNumber: r.phone_number,
      })),
      requests: (requests ?? []).map((req) => ({
        ...req,
        restaurantName: restById.get(req.restaurant_id)?.name ?? "Restaurant",
      })),
    };
  });

export const adminRepairNumberWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sid: z.string().trim().min(1) }))
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const updated = await setNumberVoiceUrl(data.sid, voiceUrl);
    await recordAdminAction(db, context.userId, {
      action: "phone.repair",
      targetType: "number",
      targetId: updated.sid,
      label: updated.phone_number,
    });
    return { sid: updated.sid, voiceUrl: updated.voice_url ?? voiceUrl };
  });

export const adminSetPhoneNumberEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ phoneNumber: z.string().regex(/^\+61\d{9}$/), enabled: z.boolean() }))
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    if (data.enabled) {
      const owned = await findOwnedNumber(data.phoneNumber);
      if (!owned || !availableInventoryNumbers([owned], []).length) {
        throw new Error("That number is not an active Australian voice number in Twilio.");
      }
      const { error } = await db
        .from("phone_number_pool")
        .upsert(
          { phone_number: owned.phone_number, provider_sid: owned.sid, added_by: context.userId },
          { onConflict: "phone_number", ignoreDuplicates: true },
        );
      if (error) throw new Error(error.message);
      await recordAdminAction(db, context.userId, {
        action: "phone.enable",
        targetType: "number",
        label: data.phoneNumber,
      });
      return { phoneNumber: data.phoneNumber, enabled: true };
    }

    const { data: linked } = await db
      .from("restaurants")
      .select("id, name")
      .eq("phone_number", data.phoneNumber)
      .maybeSingle();
    if (linked) {
      throw new Error(`Release this number from ${linked.name} before disabling it.`);
    }
    const { error } = await db
      .from("phone_number_pool")
      .delete()
      .eq("phone_number", data.phoneNumber)
      .is("restaurant_id", null);
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: "phone.disable",
      targetType: "number",
      label: data.phoneNumber,
    });
    return { phoneNumber: data.phoneNumber, enabled: false };
  });

export const adminEnableAllFreeNumbers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const [owned, { data: restaurants }] = await Promise.all([
      listOwnedNumbers(),
      db.from("restaurants").select("phone_number, phone_number_sid"),
    ]);
    const free = availableInventoryNumbers(owned, restaurants ?? []);
    if (!free.length) return { enabledCount: 0 };
    const { error } = await db.from("phone_number_pool").upsert(
      free.map((num) => ({
        phone_number: num.phone_number,
        provider_sid: num.sid,
        added_by: context.userId,
      })),
      { onConflict: "phone_number", ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: "phone.enable_all",
      targetType: "platform",
      label: `${free.length} number${free.length === 1 ? "" : "s"}`,
      details: { numbers: free.map((num) => num.phone_number) },
    });
    return { enabledCount: free.length };
  });

export const adminClearNumberRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { error } = await db
      .from("phone_number_requests")
      .delete()
      .eq("restaurant_id", data.restaurantId);
    if (error) throw new Error(error.message);
    await recordAdminAction(db, context.userId, {
      action: "phone.clear_request",
      targetType: "restaurant",
      targetId: data.restaurantId,
      label: await restaurantName(db, data.restaurantId),
      restaurantId: data.restaurantId,
    });
    return { cleared: true };
  });

const ACTIVITY_PAGE = 100;
const ACTIVITY_MAX = 1000;

/** Calls, orders, reservations and callbacks across restaurants, newest first, with filters. */
export const listAdminActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({
        restaurantId: z.string().uuid().optional(),
        from: z.string().date().optional(),
        to: z.string().date().optional(),
        source: z.enum(["all", "real", "test"]).optional(),
        search: z.string().trim().max(80).optional(),
        limit: z.number().int().min(ACTIVITY_PAGE).max(ACTIVITY_MAX).optional(),
      })
      .optional(),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const restFilter = data?.restaurantId;
    const limit = data?.limit ?? ACTIVITY_PAGE;
    const bounds = dateRangeBounds(data?.from, data?.to);
    const source = data?.source ?? "all";
    // Characters that would change the meaning of the search filter are dropped.
    const term = (data?.search ?? "").replace(/[,()%*\\"']/g, " ").trim();
    const like = `"%${term}%"`;

    // One extra row tells whether older rows exist.
    let callsQ = db
      .from("calls")
      .select("*, call_recordings(id, status, duration_seconds, expires_at)")
      .order("started_at", { ascending: false })
      .limit(limit + 1);
    let ordersQ = db
      .from("orders")
      .select(
        "*, call:calls!orders_call_id_fkey(id, direction, access_source, purpose, summary, transcript, usage_seconds, call_recordings(id, status, duration_seconds, expires_at))",
      )
      .order("created_at", { ascending: false })
      .limit(limit + 1);
    let resQ = db
      .from("reservations")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit + 1);
    let cbQ = db
      .from("callback_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit + 1);

    if (restFilter) {
      callsQ = callsQ.eq("restaurant_id", restFilter);
      ordersQ = ordersQ.eq("restaurant_id", restFilter);
      resQ = resQ.eq("restaurant_id", restFilter);
      cbQ = cbQ.eq("restaurant_id", restFilter);
    }
    if (bounds.from) {
      callsQ = callsQ.gte("started_at", bounds.from);
      ordersQ = ordersQ.gte("created_at", bounds.from);
      resQ = resQ.gte("created_at", bounds.from);
      cbQ = cbQ.gte("created_at", bounds.from);
    }
    if (bounds.to) {
      callsQ = callsQ.lt("started_at", bounds.to);
      ordersQ = ordersQ.lt("created_at", bounds.to);
      resQ = resQ.lt("created_at", bounds.to);
      cbQ = cbQ.lt("created_at", bounds.to);
    }
    if (source === "real") {
      callsQ = callsQ.neq("direction", "test");
      ordersQ = ordersQ.neq("source", "test");
      resQ = resQ.neq("source", "test");
    } else if (source === "test") {
      callsQ = callsQ.eq("direction", "test");
      ordersQ = ordersQ.eq("source", "test");
      resQ = resQ.eq("source", "test");
    }
    if (term) {
      callsQ = callsQ.or(`customer_phone.ilike.${like},summary.ilike.${like}`);
      ordersQ = ordersQ.or(
        `customer_name.ilike.${like},customer_phone.ilike.${like},order_number.ilike.${like}`,
      );
      resQ = resQ.or(
        `customer_name.ilike.${like},customer_phone.ilike.${like},reservation_number.ilike.${like}`,
      );
      cbQ = cbQ.or(`customer_name.ilike.${like},customer_phone.ilike.${like}`);
    }

    const [restaurantsRes, ghlIntegrationsRes, callsRes, ordersRes, resRes, cbRes] =
      await Promise.all([
        db.from("restaurants").select("id, name, timezone").order("name"),
        db
          .from("restaurant_ghl_integrations")
          .select("restaurant_id, location_id, private_token_prefix"),
        callsQ,
        ordersQ,
        resQ,
        cbQ,
      ]);
    if (callsRes.error || ordersRes.error || resRes.error || cbRes.error) {
      console.error(
        "Admin activity read failed:",
        (callsRes.error ?? ordersRes.error ?? resRes.error ?? cbRes.error)?.message,
      );
      throw new Error("Could not load activity");
    }
    const restaurants = restaurantsRes.data ?? [];
    const calls = callsRes.data.slice(0, limit);
    const orders = ordersRes.data.slice(0, limit);
    const reservations = resRes.data.slice(0, limit);
    const callbacks = cbRes.data.slice(0, limit);

    const orderIds = orders.map((o) => o.id);
    const callIds = calls.map((c) => c.id);
    const [{ data: orderItems }, madeOrders, madeReservations, madeCallbacks] = await Promise.all([
      orderIds.length
        ? db.from("order_items").select("*").in("order_id", orderIds)
        : Promise.resolve({ data: [] as Database["public"]["Tables"]["order_items"]["Row"][] }),
      callIds.length
        ? db.from("orders").select("call_id, order_number").in("call_id", callIds)
        : Promise.resolve({ data: [] as { call_id: string | null; order_number: string }[] }),
      callIds.length
        ? db.from("reservations").select("call_id, reservation_number").in("call_id", callIds)
        : Promise.resolve({ data: [] as { call_id: string | null; reservation_number: string }[] }),
      callIds.length
        ? db.from("callback_requests").select("call_id").in("call_id", callIds)
        : Promise.resolve({ data: [] as { call_id: string | null }[] }),
    ]);

    const restMap = new Map(restaurants.map((r) => [r.id, r]));
    const syncableRestIds = new Set(
      (ghlIntegrationsRes.data ?? [])
        .filter((row) => Boolean(row.location_id?.trim() && row.private_token_prefix))
        .map((row) => row.restaurant_id),
    );
    const produced = (callId: string) => [
      ...(madeOrders.data ?? [])
        .filter((row) => row.call_id === callId)
        .map((row) => `Order ${row.order_number}`),
      ...(madeReservations.data ?? [])
        .filter((row) => row.call_id === callId)
        .map((row) => `Reservation ${row.reservation_number}`),
      ...(madeCallbacks.data ?? [])
        .filter((row) => row.call_id === callId)
        .map(() => "Callback request"),
    ];

    return {
      restaurants,
      hasMore:
        limit < ACTIVITY_MAX &&
        [callsRes, ordersRes, resRes, cbRes].some((result) => result.data.length > limit),
      limit,
      calls: calls.map((c) => ({
        ...c,
        restaurantName: restMap.get(c.restaurant_id)?.name ?? "Restaurant",
        timezone: restMap.get(c.restaurant_id)?.timezone ?? "Australia/Sydney",
        durationSeconds: c.ended_at
          ? Math.max(
              0,
              Math.round(
                (new Date(c.ended_at).getTime() - new Date(c.started_at).getTime()) / 1000,
              ),
            )
          : null,
        produced: produced(c.id),
        canSyncCall: syncableRestIds.has(c.restaurant_id),
      })),
      orders: orders.map((o) => ({
        ...o,
        restaurantName: restMap.get(o.restaurant_id)?.name ?? "Restaurant",
        timezone: restMap.get(o.restaurant_id)?.timezone ?? "Australia/Sydney",
        canSyncCall: syncableRestIds.has(o.restaurant_id),
        items: (orderItems ?? []).filter((item) => item.order_id === o.id),
      })),
      reservations: reservations.map((r) => ({
        ...r,
        restaurantName: restMap.get(r.restaurant_id)?.name ?? "Restaurant",
      })),
      callbacks: callbacks.map((cb) => ({
        ...cb,
        restaurantName: restMap.get(cb.restaurant_id)?.name ?? "Restaurant",
      })),
    };
  });

export const adminUpdateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      orderId: z.string().uuid(),
      status: z.enum(["new", "accepted", "preparing", "ready", "completed", "cancelled"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { data: prior } = await db
      .from("orders")
      .select("status")
      .eq("id", data.orderId)
      .maybeSingle();
    const { data: order, error } = await db
      .from("orders")
      .update({ status: data.status })
      .eq("id", data.orderId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (prior?.status !== order.status) {
      await recordAdminAction(db, context.userId, {
        action: "activity.order_status",
        targetType: "order",
        targetId: order.id,
        label: order.order_number,
        restaurantId: order.restaurant_id,
        details: { from: prior?.status ?? null, to: order.status },
      });
    }
    return order;
  });

export const adminUpdateReservationStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      reservationId: z.string().uuid(),
      status: z.enum(["confirmed", "arrived", "completed", "cancelled"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { data: prior } = await db
      .from("reservations")
      .select("status")
      .eq("id", data.reservationId)
      .maybeSingle();
    const { data: reservation, error } = await db
      .from("reservations")
      .update({ status: data.status })
      .eq("id", data.reservationId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (prior?.status !== reservation.status) {
      await recordAdminAction(db, context.userId, {
        action: "activity.reservation_status",
        targetType: "reservation",
        targetId: reservation.id,
        label: reservation.reservation_number,
        restaurantId: reservation.restaurant_id,
        details: { from: prior?.status ?? null, to: reservation.status },
      });
    }
    return reservation;
  });

export const adminUpdateCallbackStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      callbackId: z.string().uuid(),
      status: z.enum(["new", "contacted", "closed"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = await requirePlatformAdmin(context.userId);
    const { data: prior } = await db
      .from("callback_requests")
      .select("status")
      .eq("id", data.callbackId)
      .maybeSingle();
    const { data: callback, error } = await db
      .from("callback_requests")
      .update({ status: data.status })
      .eq("id", data.callbackId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (prior?.status !== callback.status) {
      await recordAdminAction(db, context.userId, {
        action: "activity.callback_status",
        targetType: "callback",
        targetId: callback.id,
        label: callback.customer_name,
        restaurantId: callback.restaurant_id,
        details: { from: prior?.status ?? null, to: callback.status },
      });
    }
    return callback;
  });

export const getAdminSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context.userId);
    const { RECEPTIONIST_MODEL } = await import("@/lib/receptionist-data.server");
    const { GEMINI_MODEL } = await import("@/lib/gemini.server");
    return {
      twilio: phoneProviderReady(),
      expectedVoiceUrl: voiceUrl,
      googlePlacesConfigured: Boolean(process.env["GOOGLE_PLACES_API_KEY"]?.trim()),
      aiGatewayConfigured: Boolean(process.env["OPENAI_API_KEY"]?.trim()),
      geminiConfigured: Boolean(process.env["GEMINI_API_KEY"]?.trim()),
      geminiModel: GEMINI_MODEL,
      receptionistModel: RECEPTIONIST_MODEL,
      economyCallModel: ECONOMY_CALL_MODEL,
    };
  });
