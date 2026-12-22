import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { parsePlanId } from "@/lib/subscription-rules";
import { isValidVoiceSetting } from "@/lib/voice-config";

const optionalText = z.string().trim().max(500).optional();
const restaurantPatch = z.object({
  restaurantId: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  notification_email: z.string().trim().email().max(200).optional(),
  address_line1: optionalText,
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
  max_delivery_distance_km: z.number().min(0).max(200).nullable().optional(),
  reservation_max_party_size: z.number().int().min(1).max(100).optional(),
  reservation_slot_minutes: z.number().int().min(15).max(360).optional(),
  reservation_capacity: z.number().int().min(1).max(1000).optional(),
  reservation_advance_days: z.number().int().min(1).max(365).optional(),
  reservation_min_party_size: z.number().int().min(1).max(100).optional(),
  reservation_notice_minutes: z.number().int().min(0).max(10080).optional(),
  reservation_requires_approval: z.boolean().optional(),
  reservation_custom_question: z.string().trim().max(300).optional(),
  reservation_question_required: z.boolean().optional(),
  reservation_guest_email_required: z.boolean().optional(),
  reservation_self_service_enabled: z.boolean().optional(),
  reservation_seating_enabled: z.boolean().optional(),
  reservation_change_notice_minutes: z.number().int().min(0).max(10080).optional(),
  reservation_color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Enter a valid 6-digit hex colour")
    .optional(),
  sms_order_confirmation_enabled: z.boolean().optional(),
  call_recording_enabled: z.boolean().optional(),
  call_recording_retention_days: z.union([z.literal(30), z.literal(90)]).optional(),
});

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [
      { data: memberships, error: membershipError },
      { data: profile, error: profileError },
      { data: passwordReq, error: passwordReqError },
    ] = await Promise.all([
      context.supabase
        .from("user_roles")
        .select("restaurant_id, role")
        .order("created_at", { ascending: true }),
      context.supabase.from("profiles").select("*").eq("id", context.userId).maybeSingle(),
      context.supabase
        .from("owner_password_requirements")
        .select("must_change_password")
        .eq("user_id", context.userId)
        .maybeSingle(),
    ]);
    if (membershipError) throw new Error(membershipError.message);
    if (profileError) throw new Error(profileError.message);
    if (passwordReqError) throw new Error(passwordReqError.message);

    const ids = memberships.map((membership) => membership.restaurant_id);
    const { data: restaurants, error } = ids.length
      ? await context.supabase.from("restaurants").select("*").in("id", ids)
      : { data: [], error: null };
    if (error) throw new Error(error.message);
    const email = context.claims["email"];
    return {
      profile,
      enforceSubscriptions: false,
      mustChangePassword: passwordReq?.must_change_password === true,
      accountEmail: typeof email === "string" && email.trim() ? email.trim() : null,
      restaurants: ids.flatMap((id) => {
        const restaurant = restaurants.find((item) => item.id === id);
        const membership = memberships.find((item) => item.restaurant_id === id);
        return restaurant && membership
          ? [
              {
                ...restaurant,
                role: membership.role,
                packageId: parsePlanId(restaurant.package),
                subscription: null,
              },
            ]
          : [];
      }),
    };
  });

export const createRestaurant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      name: z.string().trim().min(2).max(120),
      notificationEmail: z.string().trim().email().max(200),
    }),
  )
  .handler(async () => {
    throw new Error(
      "Restaurant accounts are provisioned by 3onShift. Please contact us to add a venue.",
    );
  });

export const completeTemporaryPasswordChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      newPassword: z.string().min(8, "Use at least 8 characters.").max(128),
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const updated = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
      password: data.newPassword,
    });
    if (updated.error) {
      throw new Error(updated.error.message || "Could not update password.");
    }
    const { error: clearErr } = await supabaseAdmin
      .from("owner_password_requirements")
      .update({ must_change_password: false, cleared_at: new Date().toISOString() })
      .eq("user_id", context.userId);
    if (clearErr) {
      throw new Error(
        "Password updated, but could not clear temporary password requirement. Try again.",
      );
    }
    return { updated: true };
  });

export const clearRecoveredPasswordRequirement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("owner_password_requirements")
      .update({ must_change_password: false, cleared_at: new Date().toISOString() })
      .eq("user_id", context.userId)
      .eq("must_change_password", true);
    return { cleared: true };
  });

export const updateRestaurant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantPatch)
  .handler(async ({ data, context }) => {
    const { restaurantId, ...rawPatch } = data;
    const touchesReservations =
      rawPatch.reservations_enabled === true ||
      Object.entries(rawPatch).some(
        ([key, value]) => value !== undefined && key.startsWith("reservation_"),
      );
    if (touchesReservations) {
      const { checkServiceAccess } = await import("@/lib/subscriptions.server");
      if (!(await checkServiceAccess(restaurantId, "reservations")).allowed) {
        throw new Error("Not available in your plan. Please contact us to upgrade.");
      }
    }
    const patch = Object.fromEntries(
      Object.entries(rawPatch).filter(([, value]) => value !== undefined),
    ) as Database["public"]["Tables"]["restaurants"]["Update"];
    const { data: restaurant, error } = await context.supabase
      .from("restaurants")
      .update(patch)
      .eq("id", restaurantId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return restaurant;
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ displayName: z.string().trim().min(1).max(100), phone: z.string().trim().max(30) }),
  )
  .handler(async ({ data, context }) => {
    const { data: profile, error } = await context.supabase
      .from("profiles")
      .upsert({ id: context.userId, display_name: data.displayName, phone: data.phone || null })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return profile;
  });

export const getOpeningHours = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: hours, error } = await context.supabase
      .from("opening_hours")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .order("day_of_week");
    if (error) throw new Error(error.message);
    return hours;
  });

export const saveOpeningHours = createServerFn({ method: "POST" })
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
    const rows = data.hours.map((row) => ({ ...row, restaurant_id: data.restaurantId }));
    const { data: hours, error } = await context.supabase
      .from("opening_hours")
      .upsert(rows, { onConflict: "restaurant_id,day_of_week" })
      .select("*");
    if (error) throw new Error(error.message);
    return hours;
  });
