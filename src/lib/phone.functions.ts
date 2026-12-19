import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  PHONE_PUBLIC_ORIGIN,
  PHONE_VOICE_PATH,
  canActivateNumber,
  canUseReadyNumber,
  connectionChecks,
  missingBusinessDetails,
  normaliseAuNumber,
} from "./phone-rules";
import {
  PhoneProviderError,
  findOwnedNumber,
  listOwnedNumbers,
  phoneProviderReady,
  purchaseNumber,
  searchAvailableNumbers,
  setNumberVoiceUrl,
} from "./twilio.server";
import { availableInventoryNumbers } from "./phone-inventory";
import { recordAdminAction, restaurantName } from "./admin-audit.server";

type AuthContext = { supabase: SupabaseClient<Database>; userId: string };

const restaurantInput = z.object({ restaurantId: z.string().uuid() });
const voiceUrl = `${PHONE_PUBLIC_ORIGIN}${PHONE_VOICE_PATH}`;

async function requireOwner(context: AuthContext, restaurantId: string) {
  const { data, error } = await context.supabase.rpc("has_restaurant_role", {
    _restaurant_id: restaurantId,
    _roles: ["owner"],
  });
  if (error || !data) throw new Error("Only the restaurant owner can change phone setup");
}
async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}
async function isPlatformAdmin(userId: string) {
  const { data } = await (
    await admin()
  )
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

export const getPhoneSetup = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    // Reads go through the signed-in user's access, so other restaurants' setups are never returned.
    const { data: restaurant, error } = await context.supabase
      .from("restaurants")
      .select("id, phone_number")
      .eq("id", data.restaurantId)
      .single();
    if (error) throw new Error("You do not have access to this restaurant");
    const [{ data: setup }, { data: lastCall }, reviewer] = await Promise.all([
      context.supabase
        .from("phone_setups")
        .select("*")
        .eq("restaurant_id", restaurant.id)
        .maybeSingle(),
      context.supabase
        .from("calls")
        .select("id, started_at, outcome")
        .eq("restaurant_id", restaurant.id)
        .eq("access_source", "phone")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      isPlatformAdmin(context.userId),
    ]);
    const { data: request } = restaurant.phone_number
      ? { data: null }
      : await (
          await admin()
        )
          .from("phone_number_requests")
          .select("status, requested_number, error_message")
          .eq("restaurant_id", restaurant.id)
          .maybeSingle();
    return {
      setup,
      lastCall,
      numberRequest: request,
      provider: phoneProviderReady(),
      isPlatformAdmin: reviewer,
    };
  });

const setupPatch = z.object({
  restaurantId: z.string().uuid(),
  number_choice: z.enum(["keep", "new"]).optional(),
  legal_name: z.string().trim().max(200).optional(),
  business_number: z.string().trim().max(20).optional(),
  business_address: z.string().trim().max(300).optional(),
  website: z.string().trim().max(300).optional(),
  representative_name: z.string().trim().max(120).optional(),
  representative_email: z.string().trim().max(200).optional(),
  existing_number: z.string().trim().max(30).optional(),
  carrier: z.string().trim().max(60).optional(),
  service_type: z.enum(["mobile", "landline", "hosted", "other", ""]).optional(),
  forwarding_mode: z.enum(["unanswered", "all", ""]).optional(),
});

export const savePhoneSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(setupPatch)
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.restaurantId);
    const { restaurantId, ...raw } = data;
    const patch = Object.fromEntries(
      Object.entries(raw).filter(([, value]) => value !== undefined),
    );
    if (
      typeof patch["existing_number"] === "string" &&
      patch["existing_number"] &&
      !normaliseAuNumber(patch["existing_number"])
    )
      throw new Error("Enter a valid Australian phone number");
    const db = await admin();
    const { data: current } = await db
      .from("phone_setups")
      .select("check_status")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();
    const businessFields = [
      "legal_name",
      "business_number",
      "business_address",
      "website",
      "representative_name",
      "representative_email",
    ];
    const locked =
      current && ["submitted", "under_review", "approved"].includes(current.check_status);
    if (locked && businessFields.some((field) => field in patch))
      throw new Error(
        "Business details can't be changed while they are being checked or after approval",
      );
    const forwardingChanged = ["existing_number", "service_type", "forwarding_mode"].some(
      (field) => field in patch,
    );
    const { data: setup, error } = await db
      .from("phone_setups")
      .upsert({
        restaurant_id: restaurantId,
        ...patch,
        ...(forwardingChanged ? { forwarding_confirmed_at: null } : {}),
        updated_at: new Date().toISOString(),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return setup;
  });

export const submitBusinessCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.restaurantId);
    const db = await admin();
    const { data: setup } = await db
      .from("phone_setups")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .maybeSingle();
    if (!setup) throw new Error("Save your business details first");
    if (!["not_started", "details_needed", "changes_needed"].includes(setup.check_status))
      throw new Error("These details have already been submitted");
    const missing = missingBusinessDetails(setup);
    if (missing.length) {
      await db
        .from("phone_setups")
        .update({ check_status: "details_needed" })
        .eq("restaurant_id", data.restaurantId);
      throw new Error(`Still needed: ${missing.join(", ")}`);
    }
    const { data: updated, error } = await db
      .from("phone_setups")
      .update({
        check_status: "submitted",
        check_message: "",
        submitted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("restaurant_id", data.restaurantId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return updated;
  });

async function activationContext(
  context: AuthContext,
  restaurantId: string,
  costsAccepted: boolean,
) {
  await requireOwner(context, restaurantId);
  const db = await admin();
  const [{ data: restaurant }, { data: setup }, { data: record }] = await Promise.all([
    db.from("restaurants").select("id, name, suburb, phone_number").eq("id", restaurantId).single(),
    db.from("phone_setups").select("*").eq("restaurant_id", restaurantId).maybeSingle(),
    db
      .from("phone_provider_records")
      .select("bundle_sid, address_sid")
      .eq("restaurant_id", restaurantId)
      .maybeSingle(),
  ]);
  if (!restaurant || !setup) throw new Error("Complete the earlier phone setup steps first");
  const gate = canActivateNumber(setup, costsAccepted, Boolean(restaurant.phone_number));
  if (!gate.ok) throw new Error(gate.reason);
  if (!record?.bundle_sid || !record.address_sid)
    throw new Error("Your approval is still being finalised. Please try again shortly.");
  if (!phoneProviderReady().connected)
    throw new Error(
      "Phone numbers aren't available yet. 3onShift is still finishing its phone service setup.",
    );
  return { db, restaurant, record };
}

export const searchAiNumbers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const { restaurant } = await activationContext(context, data.restaurantId, true);
    try {
      const numbers = await searchAvailableNumbers(restaurant.suburb);
      return {
        numbers: numbers.map((number) => ({
          phoneNumber: number.phone_number,
          label: number.friendly_name,
          locality: number.locality ?? "",
        })),
        error: null,
      };
    } catch (error) {
      if (error instanceof PhoneProviderError)
        return {
          numbers: [],
          error: "We couldn't load available numbers right now. Please try again shortly.",
        };
      throw error;
    }
  });

export const activateAiNumber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      phoneNumber: z.string().regex(/^\+61\d{9}$/),
      costsAccepted: z.literal(true),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, restaurant, record } = await activationContext(
      context,
      data.restaurantId,
      data.costsAccepted,
    );
    const label = `3onShift ${restaurant.id}`;

    async function assign(sid: string, phoneNumber: string) {
      const { error } = await db
        .from("restaurants")
        .update({ phone_number: phoneNumber, phone_number_sid: sid })
        .eq("id", restaurant.id);
      if (error)
        throw new Error(
          "The number is active but could not be saved. Please contact 3onShift before trying again.",
        );
      await db
        .from("phone_number_requests")
        .update({
          status: "purchased",
          provider_sid: sid,
          error_message: null,
          updated_at: new Date().toISOString(),
        })
        .eq("restaurant_id", restaurant.id);
      await db
        .from("phone_setups")
        .update({ costs_accepted_at: new Date().toISOString() })
        .eq("restaurant_id", restaurant.id);
      return { status: "active" as const, phoneNumber, message: "" };
    }

    // One request row per restaurant: a double-click or retry can never start a second purchase.
    const { error: claimError } = await db.from("phone_number_requests").insert({
      restaurant_id: restaurant.id,
      requested_number: data.phoneNumber,
      requested_by: context.userId,
    });
    if (claimError) {
      const { data: existing } = await db
        .from("phone_number_requests")
        .select("*")
        .eq("restaurant_id", restaurant.id)
        .single();
      if (!existing) throw new Error("Activation could not start. Please try again.");
      if (existing.status !== "failed") {
        // An earlier attempt may have succeeded: check with the provider before anything is bought again.
        const owned = await findOwnedNumber(existing.requested_number).catch(() => undefined);
        if (owned === undefined)
          return {
            status: "checking" as const,
            phoneNumber: existing.requested_number,
            message:
              "We're still confirming your earlier activation. Nothing has been bought twice. Please try again in a minute.",
          };
        if (owned && owned.friendly_name === label) {
          await setNumberVoiceUrl(owned.sid, voiceUrl).catch(() => undefined);
          return assign(owned.sid, owned.phone_number);
        }
      }
      // The earlier attempt bought nothing: reuse the same request row for this attempt.
      const { data: retried } = await db
        .from("phone_number_requests")
        .update({
          requested_number: data.phoneNumber,
          status: "pending",
          error_message: null,
          requested_by: context.userId,
          updated_at: new Date().toISOString(),
        })
        .eq("restaurant_id", restaurant.id)
        .eq("updated_at", existing.updated_at)
        .select("restaurant_id")
        .maybeSingle();
      if (!retried)
        return {
          status: "checking" as const,
          phoneNumber: data.phoneNumber,
          message: "Activation is already in progress.",
        };
    }

    try {
      const bought = await purchaseNumber({
        phoneNumber: data.phoneNumber,
        friendlyName: label,
        voiceUrl,
        bundleSid: record.bundle_sid,
        addressSid: record.address_sid,
      });
      return await assign(bought.sid, bought.phone_number);
    } catch (error) {
      if (error instanceof PhoneProviderError && error.status >= 400 && error.status < 500) {
        await db
          .from("phone_number_requests")
          .update({
            status: "failed",
            error_message: error.body.slice(0, 500),
            updated_at: new Date().toISOString(),
          })
          .eq("restaurant_id", restaurant.id);
        return {
          status: "unavailable" as const,
          phoneNumber: data.phoneNumber,
          message:
            "That number couldn't be activated. Nothing was charged. Please choose another number.",
        };
      }
      await db
        .from("phone_number_requests")
        .update({
          status: "uncertain",
          error_message: error instanceof Error ? error.message.slice(0, 500) : "Unknown outcome",
          updated_at: new Date().toISOString(),
        })
        .eq("restaurant_id", restaurant.id);
      return {
        status: "checking" as const,
        phoneNumber: data.phoneNumber,
        message:
          "We couldn't confirm the activation. Please try again in a minute; we'll check before buying anything.",
      };
    }
  });

// Reads live provider inventory without buying numbers, configuring calls or changing assignments.
async function phoneInventory(db: SupabaseClient<Database>) {
  const owned = availableInventoryNumbers(await listOwnedNumbers(), []);
  if (!owned.length) return { owned, assigned: [] };
  const numbers = owned.map((number) => number.phone_number);
  const [{ data: restaurants, error: restaurantError }, { data: pool, error: poolError }] =
    await Promise.all([
      db
        .from("restaurants")
        .select("id, name, phone_number, phone_number_sid")
        .or(
          `phone_number.in.(${numbers.join(",")}),phone_number_sid.in.(${owned.map((number) => number.sid).join(",")})`,
        )
        .limit(2000),
      db
        .from("phone_number_pool")
        .select("phone_number, provider_sid, restaurant_id")
        .in("phone_number", numbers)
        .not("restaurant_id", "is", null)
        .limit(2000),
    ]);
  if (restaurantError || poolError)
    throw new Error("We couldn't check which numbers are free. Please try again.");
  const assigned = [
    ...restaurants.map((row) => ({ ...row, restaurant_id: row.id })),
    ...pool.map((row) => ({
      phone_number: row.phone_number,
      phone_number_sid: row.provider_sid,
      restaurant_id: row.restaurant_id,
      name:
        restaurants.find((restaurant) => restaurant.id === row.restaurant_id)?.name ??
        "A restaurant",
    })),
  ];
  return { owned, assigned };
}

export const listReadyNumbers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.restaurantId);
    const db = await admin();
    const [{ owned, assigned }, { data: enabledRows, error: poolError }] = await Promise.all([
      phoneInventory(db),
      db.from("phone_number_pool").select("phone_number").is("restaurant_id", null).limit(2000),
    ]);
    if (poolError)
      throw new Error("We couldn't check which numbers are enabled. Please try again.");
    const enabledSet = new Set((enabledRows ?? []).map((row) => row.phone_number));
    return availableInventoryNumbers(owned, assigned)
      .filter((row) => enabledSet.has(row.phone_number))
      .map((row) => row.phone_number);
  });

export const claimReadyNumber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      phoneNumber: z.string().regex(/^\+61\d{9}$/),
      costsAccepted: z.literal(true),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.restaurantId);
    const db = await admin();
    const [{ data: restaurant }, { data: setup }] = await Promise.all([
      db.from("restaurants").select("id, phone_number").eq("id", data.restaurantId).single(),
      db
        .from("phone_setups")
        .select("number_choice")
        .eq("restaurant_id", data.restaurantId)
        .maybeSingle(),
    ]);
    if (!restaurant) throw new Error("Restaurant not found");
    const gate = canUseReadyNumber(
      setup?.number_choice ?? null,
      data.costsAccepted,
      Boolean(restaurant.phone_number),
    );
    if (!gate.ok) throw new Error(gate.reason);
    const owned = await findOwnedNumber(data.phoneNumber);
    if (!owned || !availableInventoryNumbers([owned], []).length)
      return {
        status: "unavailable" as const,
        message: "That number is no longer available. Please choose another.",
      };
    const { data: taken, error: takenError } = await db
      .from("restaurants")
      .select("id")
      .eq("phone_number", data.phoneNumber)
      .maybeSingle();
    if (takenError) throw new Error("We couldn't check that number. Please try again.");
    if (taken)
      return {
        status: "unavailable" as const,
        message: "That number was just taken. Please choose another.",
      };
    const now = new Date().toISOString();
    // Only numbers enabled by an admin in phone_number_pool (and still unlinked) can be claimed by a restaurant.
    const { data: claimed } = await db
      .from("phone_number_pool")
      .update({ restaurant_id: restaurant.id, assigned_at: now })
      .eq("phone_number", data.phoneNumber)
      .is("restaurant_id", null)
      .select("id, phone_number, provider_sid")
      .maybeSingle();
    if (!claimed)
      return {
        status: "unavailable" as const,
        message: "That number is disabled or was just taken. Please choose another.",
      };
    try {
      await setNumberVoiceUrl(owned.sid, voiceUrl);
    } catch (error) {
      await db
        .from("phone_number_pool")
        .update({ restaurant_id: null, assigned_at: null })
        .eq("id", claimed.id)
        .eq("restaurant_id", restaurant.id);
      throw error;
    }
    const { error } = await db
      .from("restaurants")
      .update({ phone_number: claimed.phone_number, phone_number_sid: owned.sid })
      .eq("id", restaurant.id);
    if (error) {
      await db
        .from("phone_number_pool")
        .update({ restaurant_id: null, assigned_at: null })
        .eq("id", claimed.id);
      throw new Error("The number could not be saved. Please try again.");
    }
    await db.from("phone_setups").upsert({
      restaurant_id: restaurant.id,
      number_choice: setup?.number_choice === "new" ? "new" : "keep",
      costs_accepted_at: now,
      updated_at: now,
    });
    return { status: "active" as const, message: "" };
  });

async function requireReviewer(userId: string) {
  if (!(await isPlatformAdmin(userId))) throw new Error("You do not have access to ready numbers");
  return admin();
}

export const listNumberPool = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requireReviewer(context.userId);
    const { owned, assigned } = await phoneInventory(db);
    return owned.map((row) => ({
      id: row.sid,
      phoneNumber: row.phone_number,
      usedBy:
        assigned.find(
          (item) => item.phone_number === row.phone_number || item.phone_number_sid === row.sid,
        )?.name ?? null,
    }));
  });

export const addPoolNumber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ phoneNumber: z.string().trim().max(30) }))
  .handler(async ({ data, context }) => {
    const db = await requireReviewer(context.userId);
    const phoneNumber = normaliseAuNumber(data.phoneNumber);
    if (!phoneNumber || !/^\+61\d{9}$/.test(phoneNumber))
      throw new Error("Enter a valid Australian phone number");
    const { data: taken } = await db
      .from("restaurants")
      .select("id")
      .eq("phone_number", phoneNumber)
      .maybeSingle();
    if (taken) throw new Error("A restaurant is already using that number");
    // Only a number the platform's phone account really owns can go on the list.
    let owned;
    try {
      owned = await findOwnedNumber(phoneNumber);
      if (owned) await setNumberVoiceUrl(owned.sid, voiceUrl);
    } catch (error) {
      if (error instanceof PhoneProviderError)
        throw new Error(
          "The phone provider refused the request. Check the number is active in your phone account and that the account can update numbers.",
        );
      throw error;
    }
    if (!owned)
      throw new Error(
        "That number isn't in your phone account yet. Buy and approve it there first, then add it here.",
      );
    const { error } = await db
      .from("phone_number_pool")
      .insert({ phone_number: phoneNumber, provider_sid: owned.sid, added_by: context.userId });
    if (error)
      throw new Error(
        error.code === "23505" ? "That number is already on the list" : error.message,
      );
    await recordAdminAction(db, context.userId, {
      action: "phone.enable",
      targetType: "number",
      targetId: owned.sid,
      label: phoneNumber,
    });
    return { phoneNumber };
  });

export const removePoolNumber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const db = await requireReviewer(context.userId);
    const { data: removed } = await db
      .from("phone_number_pool")
      .delete()
      .eq("id", data.id)
      .is("restaurant_id", null)
      .select("id, phone_number")
      .maybeSingle();
    if (!removed) throw new Error("A number a restaurant is using can't be removed");
    await recordAdminAction(db, context.userId, {
      action: "phone.disable",
      targetType: "number",
      label: removed.phone_number,
    });
    return { id: data.id };
  });

export const confirmPhoneTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ restaurantId: z.string().uuid(), kind: z.enum(["ai_number", "forwarding"]) }),
  )
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.restaurantId);
    const db = await admin();
    const { data: restaurant } = await db
      .from("restaurants")
      .select("phone_number")
      .eq("id", data.restaurantId)
      .single();
    if (!restaurant?.phone_number) throw new Error("Activate your AI number first");
    // A real answered phone call must exist; the owner's tick alone is not enough.
    // A forwarded call that reaches the receptionist also proves the AI number itself works.
    const { data: call } = await db
      .from("calls")
      .select("id")
      .eq("restaurant_id", data.restaurantId)
      .eq("access_source", "phone")
      .in("outcome", ["completed", "transferred"])
      .limit(1)
      .maybeSingle();
    if (!call)
      throw new Error(
        "We haven't seen an answered phone call yet. Call the number, speak to the receptionist, then try again.",
      );
    const now = new Date().toISOString();
    const { data: setup, error } = await db
      .from("phone_setups")
      .update(
        data.kind === "ai_number"
          ? { ai_number_tested_at: now }
          : { forwarding_confirmed_at: now, ai_number_tested_at: now },
      )
      .eq("restaurant_id", data.restaurantId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return setup;
  });

// Read-only: reports what 3onShift can see about the number, the published call address and received calls.
export const testPhoneConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    await requireOwner(context, data.restaurantId);
    const db = await admin();
    const { data: restaurant } = await db
      .from("restaurants")
      .select("phone_number")
      .eq("id", data.restaurantId)
      .single();
    if (!restaurant?.phone_number) throw new Error("Activate your AI number first");
    const provider = phoneProviderReady();
    const [owned, liveStatus, { data: call }] = await Promise.all([
      provider.connected
        ? findOwnedNumber(restaurant.phone_number).catch(() => undefined)
        : Promise.resolve(undefined),
      fetch(voiceUrl, { method: "POST", signal: AbortSignal.timeout(8000) })
        .then((response) => response.status)
        .catch(() => null),
      db
        .from("calls")
        .select("id")
        .eq("restaurant_id", data.restaurantId)
        .eq("access_source", "phone")
        .limit(1)
        .maybeSingle(),
    ]);
    return connectionChecks({
      serviceReady: provider.connected && provider.signing,
      numberFound: owned === undefined ? null : Boolean(owned),
      answerAddress: owned?.voice_url ?? null,
      expectedAddress: voiceUrl,
      liveStatus,
      callReceived: Boolean(call),
    });
  });

export const listPhoneChecks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await isPlatformAdmin(context.userId)))
      throw new Error("You do not have access to business checks");
    const db = await admin();
    const { data: setups, error } = await db
      .from("phone_setups")
      .select("*")
      .neq("check_status", "not_started")
      .order("submitted_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    const ids = setups.map((setup) => setup.restaurant_id);
    const [{ data: restaurants }, { data: records }] = ids.length
      ? await Promise.all([
          db
            .from("restaurants")
            .select("id, name, suburb, state, phone, phone_number")
            .in("id", ids),
          db
            .from("phone_provider_records")
            .select("restaurant_id, bundle_sid, address_sid")
            .in("restaurant_id", ids),
        ])
      : [{ data: [] }, { data: [] }];
    return setups.map((setup) => ({
      ...setup,
      restaurant: restaurants?.find((item) => item.id === setup.restaurant_id) ?? null,
      bundleSid:
        records?.find((item) => item.restaurant_id === setup.restaurant_id)?.bundle_sid ?? "",
      addressSid:
        records?.find((item) => item.restaurant_id === setup.restaurant_id)?.address_sid ?? "",
    }));
  });

export const reviewPhoneCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      decision: z.enum(["under_review", "approved", "changes_needed", "rejected"]),
      message: z.string().trim().max(600).default(""),
      bundleSid: z.string().trim().default(""),
      addressSid: z.string().trim().default(""),
    }),
  )
  .handler(async ({ data, context }) => {
    if (!(await isPlatformAdmin(context.userId)))
      throw new Error("You do not have access to business checks");
    const db = await admin();
    if (data.decision === "approved") {
      if (!/^BU[0-9a-f]{32}$/i.test(data.bundleSid) || !/^AD[0-9a-f]{32}$/i.test(data.addressSid))
        throw new Error(
          "Approval needs the provider's approved bundle reference (BU…) and address reference (AD…)",
        );
      const { error } = await db.from("phone_provider_records").upsert({
        restaurant_id: data.restaurantId,
        bundle_sid: data.bundleSid,
        address_sid: data.addressSid,
        reviewed_by: context.userId,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      if (error) throw new Error(error.message);
    } else if (
      (data.decision === "changes_needed" || data.decision === "rejected") &&
      !data.message
    ) {
      throw new Error("Tell the restaurant what needs to change");
    }
    const { data: setup, error } = await db
      .from("phone_setups")
      .update({
        check_status: data.decision,
        check_message: data.message,
        updated_at: new Date().toISOString(),
      })
      .eq("restaurant_id", data.restaurantId)
      .neq("check_status", "not_started")
      .select("*")
      .single();
    if (error) throw new Error("That business check could not be updated");
    await recordAdminAction(db, context.userId, {
      action: "phone.review",
      targetType: "restaurant",
      targetId: data.restaurantId,
      label: await restaurantName(db, data.restaurantId),
      restaurantId: data.restaurantId,
      details: { decision: data.decision, message: data.message },
    });
    return setup;
  });
