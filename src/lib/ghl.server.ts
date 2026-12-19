import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { resolveGhlOrderItems } from "@/lib/ghl-menu-match";
import { emitGhlEvent } from "@/lib/ghl-outbound.server";
import {
  DEFAULT_GHL_WIDGET_SCRIPT_URL,
  isValidGhlWidgetId,
  isValidGhlWidgetScriptUrl,
  normaliseGhlWebChannelMode,
  type PublicGhlWebWidget,
} from "@/lib/ghl-widget";
import { createOrderPaymentLink, markPaymentLinkSent } from "@/lib/order-payments.server";
import { requireOrderTime, checkOrderTime } from "@/lib/order-timing";
import { PHONE_PUBLIC_ORIGIN, resolveCustomerDetails } from "@/lib/phone-rules";
import {
  loadReceptionistData,
  receptionistClockLine,
  receptionistOrderRules,
} from "@/lib/receptionist-data.server";
import { issueBookingToken } from "@/lib/reservation-management.server";
import { validateAdvancedBooking } from "@/lib/reservation-rules";
import { advanceBookingCutoffMs, getOverlapWindowBounds } from "@/lib/restaurant-rules";
import { orderTimestampSchema } from "@/lib/voice-tools";
import { computeAvailableSlots } from "@/lib/widget-booking";
import { buildOrderSnapshots } from "@/lib/widget-order";

type Restaurant = Database["public"]["Tables"]["restaurants"]["Row"];
type GhlRow = Database["public"]["Tables"]["restaurant_ghl_integrations"]["Row"];

function formatAud(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export type KnowledgeBaseData = {
  restaurant: Restaurant;
  openingHours: Database["public"]["Tables"]["opening_hours"]["Row"][];
  sections: Array<{
    id: string;
    name: string;
    items: Array<{
      id: string;
      name: string;
      description: string;
      price_cents: number;
      available: boolean;
      sold_out: boolean;
      dietary_labels: string[];
      allergen_notes: string;
      option_groups: Array<{
        id: string;
        name: string;
        required: boolean;
        minimum_choices: number;
        maximum_choices: number;
        options: Array<{ id: string; name: string; price_delta_cents: number; available: boolean }>;
      }>;
    }>;
  }>;
  deliveryAreas: Array<{ postcode: string; suburb: string }>;
  seatingAreas: Array<{ id: string; name: string; capacity: number }>;
  specialDates: Array<{
    date: string;
    is_closed: boolean;
    open_time: string | null;
    close_time: string | null;
  }>;
};

export async function loadRestaurantKnowledgeBase(slug: string): Promise<KnowledgeBaseData | null> {
  const { data: restaurant, error } = await supabaseAdmin
    .from("restaurants")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (error || !restaurant) return null;

  const [hoursRes, secRes, itemRes, groupRes, optRes, areasRes, seatingRes, datesRes] =
    await Promise.all([
      supabaseAdmin
        .from("opening_hours")
        .select("*")
        .eq("restaurant_id", restaurant.id)
        .order("day_of_week"),
      supabaseAdmin
        .from("menu_sections")
        .select("id, name, position")
        .eq("restaurant_id", restaurant.id)
        .order("position"),
      supabaseAdmin
        .from("menu_items")
        .select("*")
        .eq("restaurant_id", restaurant.id)
        .order("position"),
      supabaseAdmin.from("menu_option_groups").select("*").order("position"),
      supabaseAdmin.from("menu_options").select("*").order("position"),
      supabaseAdmin
        .from("delivery_areas")
        .select("postcode, suburb")
        .eq("restaurant_id", restaurant.id)
        .order("postcode"),
      supabaseAdmin
        .from("seating_areas")
        .select("id, name, capacity")
        .eq("restaurant_id", restaurant.id)
        .eq("active", true)
        .order("name"),
      supabaseAdmin
        .from("reservation_special_dates")
        .select("date, is_closed, open_time, close_time")
        .eq("restaurant_id", restaurant.id)
        .order("date"),
    ]);

  const items = itemRes.data ?? [];
  const itemIdSet = new Set(items.map((i) => i.id));
  const groups = (groupRes.data ?? []).filter((g) => itemIdSet.has(g.menu_item_id));
  const groupIdSet = new Set(groups.map((g) => g.id));
  const options = (optRes.data ?? []).filter((o) => groupIdSet.has(o.option_group_id));

  const sectionsList = secRes.data ?? [];
  const bySection = new Map(
    sectionsList.map((s) => [
      s.id,
      { id: s.id, name: s.name, items: [] as KnowledgeBaseData["sections"][number]["items"] },
    ]),
  );
  const uncategorized: KnowledgeBaseData["sections"][number]["items"] = [];

  for (const item of items) {
    const itemGroups = groups
      .filter((g) => g.menu_item_id === item.id)
      .map((g) => ({
        id: g.id,
        name: g.name,
        required: g.required,
        minimum_choices: g.minimum_choices,
        maximum_choices: g.maximum_choices,
        options: options
          .filter((o) => o.option_group_id === g.id)
          .map((o) => ({
            id: o.id,
            name: o.name,
            price_delta_cents: o.price_delta_cents,
            available: o.available,
          })),
      }));
    const entry = {
      id: item.id,
      name: item.name,
      description: item.description,
      price_cents: item.price_cents,
      available: item.available,
      sold_out: item.sold_out,
      dietary_labels: item.dietary_labels,
      allergen_notes: item.allergen_notes,
      option_groups: itemGroups,
    };
    const bucket = bySection.get(item.section_id);
    if (bucket) bucket.items.push(entry);
    else uncategorized.push(entry);
  }

  const sections = [...bySection.values()].filter((s) => s.items.length > 0);
  if (uncategorized.length) sections.push({ id: "menu", name: "Menu", items: uncategorized });

  return {
    restaurant,
    openingHours: hoursRes.data ?? [],
    sections,
    deliveryAreas: areasRes.data ?? [],
    seatingAreas: restaurant.reservation_seating_enabled ? (seatingRes.data ?? []) : [],
    specialDates: datesRes.data ?? [],
  };
}

export async function getGhlContextPayload(restaurant: Restaurant) {
  const [data, kb] = await Promise.all([
    loadReceptionistData(restaurant.id),
    loadRestaurantKnowledgeBase(restaurant.slug),
  ]);
  return {
    ok: true,
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      phone: restaurant.phone,
      address: `${restaurant.address_line1}, ${restaurant.suburb} ${restaurant.state} ${restaurant.postcode}`,
      timezone: restaurant.timezone,
      cuisine_type: restaurant.cuisine_type,
      description: restaurant.description,
      ai_paused: restaurant.ai_paused,
      pickup_enabled: restaurant.pickup_enabled,
      delivery_enabled: restaurant.delivery_enabled,
      reservations_enabled: data.restaurant.reservations_enabled,
      pickup_preparation_minutes: restaurant.pickup_preparation_minutes,
      delivery_eta_minutes: restaurant.delivery_eta_minutes,
      delivery_fee_cents: restaurant.delivery_fee_cents,
      delivery_minimum_cents: restaurant.delivery_minimum_cents,
      allergen_policy: restaurant.allergen_policy,
      common_questions: restaurant.common_questions,
      agent_prompt: restaurant.agent_prompt,
    },
    clock_line: receptionistClockLine(restaurant.timezone),
    order_rules: receptionistOrderRules(restaurant),
    opening_hours: data.openingHours,
    special_dates: kb?.specialDates ?? [],
    delivery_areas: kb?.deliveryAreas ?? [],
    seating_areas: kb?.seatingAreas ?? [],
    menu_sections: kb?.sections ?? [],
  };
}

const availabilitySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("order"),
    order_type: z.enum(["pickup", "delivery"]),
    requested_at: orderTimestampSchema.nullable().default(null),
  }),
  z.object({
    mode: z.literal("reservation"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    party_size: z.coerce.number().int().min(1).max(100).default(2),
    seating_area_id: z.string().uuid().optional(),
  }),
]);

export async function runGhlAvailabilityCheck(restaurant: Restaurant, rawBody: unknown) {
  const parsed = availabilitySchema.parse(rawBody);
  const { data: openingHours, error: hrsErr } = await supabaseAdmin
    .from("opening_hours")
    .select("*")
    .eq("restaurant_id", restaurant.id)
    .order("day_of_week");
  if (hrsErr) throw new Error(hrsErr.message);

  if (parsed.mode === "order") {
    return {
      ok: true,
      mode: "order" as const,
      ...checkOrderTime(restaurant, openingHours ?? [], parsed.order_type, parsed.requested_at),
    };
  }

  if (!restaurant.reservations_enabled) {
    return {
      ok: true,
      mode: "reservation" as const,
      available: false,
      slots: [],
      reason: "Table reservations are not enabled.",
    };
  }

  const [{ data: specialDates }, { data: seatingAreas }] = await Promise.all([
    supabaseAdmin.from("reservation_special_dates").select("*").eq("restaurant_id", restaurant.id),
    supabaseAdmin
      .from("seating_areas")
      .select("id, name, capacity")
      .eq("restaurant_id", restaurant.id)
      .eq("active", true),
  ]);

  const special = (specialDates ?? []).find((d) => d.date === parsed.date);
  if (special?.is_closed) {
    return {
      ok: true,
      mode: "reservation" as const,
      available: false,
      slots: [],
      reason: "The restaurant is closed on that date.",
    };
  }

  const dayStart = new Date(`${parsed.date}T00:00:00.000Z`);
  dayStart.setUTCDate(dayStart.getUTCDate() - 1);
  const dayEnd = new Date(`${parsed.date}T23:59:59.999Z`);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

  let capQuery = supabaseAdmin
    .from("reservations")
    .select("reservation_start, party_size")
    .eq("restaurant_id", restaurant.id)
    .in("status", ["pending", "confirmed", "arrived"])
    .gte("reservation_start", dayStart.toISOString())
    .lte("reservation_start", dayEnd.toISOString());

  let capacity = restaurant.reservation_capacity;
  if (restaurant.reservation_seating_enabled && parsed.seating_area_id) {
    const area = (seatingAreas ?? []).find((a) => a.id === parsed.seating_area_id);
    if (area) {
      capacity = area.capacity;
      capQuery = capQuery.eq("seating_area_id", area.id);
    }
  }

  const { data: existing, error: resErr } = await capQuery;
  if (resErr) throw new Error(resErr.message);

  const effectiveHours =
    special && !special.is_closed && special.open_time && special.close_time
      ? (openingHours ?? []).map((h) => ({
          ...h,
          is_closed: false,
          open_time: special.open_time,
          close_time: special.close_time,
          second_open_time: null,
          second_close_time: null,
        }))
      : (openingHours ?? []);

  const slots = computeAvailableSlots({
    date: parsed.date,
    timezone: restaurant.timezone,
    openingHours: effectiveHours,
    slotMinutes: restaurant.reservation_slot_minutes,
    capacity,
    advanceDays: restaurant.reservation_advance_days,
    existingReservations: existing ?? [],
    partySize: parsed.party_size,
    noticeMinutes: restaurant.reservation_notice_minutes,
  });

  return {
    ok: true,
    mode: "reservation" as const,
    available: slots.length > 0,
    slots,
  };
}

const ghlChannelSchema = z.enum(["phone", "web_call", "web_chat"]).default("phone");
type GhlChannel = z.infer<typeof ghlChannelSchema>;

function ghlChannelCallFields(channel: GhlChannel = "phone") {
  if (channel === "web_call") {
    return { access_source: "browser" as const, purpose: "ghl_web_call" as const };
  }
  if (channel === "web_chat") {
    return { access_source: "browser" as const, purpose: "ghl_web_chat" as const };
  }
  return { access_source: "phone" as const, purpose: "ghl_voice" as const };
}

export async function getPublicGhlWebWidgetByRestaurantId(
  restaurantId: string,
): Promise<PublicGhlWebWidget | null> {
  const { data } = await supabaseAdmin
    .from("restaurant_ghl_integrations")
    .select("enabled, web_channel_mode, web_widget_id, web_widget_script_url")
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (!data?.enabled) return null;
  if (normaliseGhlWebChannelMode(data.web_channel_mode) !== "ghl") return null;
  const widgetId = (data.web_widget_id ?? "").trim();
  if (!isValidGhlWidgetId(widgetId)) return null;

  const rawUrl = (data.web_widget_script_url ?? "").trim();
  const scriptUrl = isValidGhlWidgetScriptUrl(rawUrl)
    ? new URL(rawUrl).toString()
    : DEFAULT_GHL_WIDGET_SCRIPT_URL;

  return {
    mode: "ghl",
    widgetId,
    scriptUrl,
  };
}

export async function getPublicGhlWebWidget(
  slug: string,
): Promise<PublicGhlWebWidget | null> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return null;
  const { data: restaurant } = await supabaseAdmin
    .from("restaurants")
    .select("id")
    .eq("slug", cleanSlug)
    .maybeSingle();
  if (!restaurant?.id) return null;
  return getPublicGhlWebWidgetByRestaurantId(restaurant.id);
}

const ghlOrderSchema = z.object({
  order_type: z.enum(["pickup", "delivery"]),
  customer_name: z.string().trim().min(1).max(120),
  customer_phone: z.string().trim().min(6).max(30),
  requested_at: orderTimestampSchema.nullable().optional(),
  delivery_address: z.string().trim().max(300).optional(),
  delivery_suburb: z.string().trim().max(120).optional(),
  delivery_postcode: z.string().trim().max(10).optional(),
  notes: z.string().trim().max(1000).optional(),
  call_id: z.string().trim().max(120).optional(),
  caller_phone: z.string().trim().max(30).optional(),
  channel: ghlChannelSchema,
  items: z
    .array(
      z.object({
        menu_item_id: z.string().uuid().optional(),
        item_name: z.string().trim().min(1).max(200).optional(),
        quantity: z.coerce.number().int().min(1).max(50).default(1),
        option_ids: z.array(z.string().uuid()).optional(),
        option_names: z.array(z.string().trim().min(1).max(200)).optional(),
        notes: z.string().trim().max(500).optional(),
      }),
    )
    .min(1)
    .max(50),
});

async function ensureGhlCallRow(input: {
  restaurantId: string;
  providerCallId?: string | undefined;
  customerPhone?: string | null | undefined;
  outcome?: string;
  channel?: GhlChannel;
}): Promise<string> {
  const providerId = input.providerCallId?.trim();
  if (providerId) {
    const { data: existing } = await supabaseAdmin
      .from("calls")
      .select("id")
      .eq("restaurant_id", input.restaurantId)
      .eq("provider_call_id", providerId)
      .maybeSingle();
    if (existing?.id) return existing.id;
  }

  const callFields = ghlChannelCallFields(input.channel);
  const { data: created, error } = await supabaseAdmin
    .from("calls")
    .insert({
      restaurant_id: input.restaurantId,
      direction: "inbound",
      access_source: callFields.access_source,
      purpose: callFields.purpose,
      provider_call_id: providerId || null,
      customer_phone: input.customerPhone?.trim() || null,
      outcome: input.outcome ?? "completed",
      ended_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !created) throw new Error(error?.message ?? "Could not record call");
  return created.id;
}

export async function createGhlOrder(
  restaurant: Restaurant,
  integration: GhlRow,
  rawBody: unknown,
) {
  const parsed = ghlOrderSchema.parse(rawBody);
  if (restaurant.ai_paused) throw new Error("The restaurant's AI assistant is currently paused.");
  if (parsed.order_type === "pickup" && !restaurant.pickup_enabled) {
    throw new Error("Pickup ordering is not enabled for this restaurant.");
  }
  if (parsed.order_type === "delivery" && !restaurant.delivery_enabled) {
    throw new Error("Delivery ordering is not enabled for this restaurant.");
  }

  const details = resolveCustomerDetails({
    name: parsed.customer_name,
    phone: parsed.customer_phone,
    callerNumber: parsed.caller_phone ?? null,
    nameRequired: true,
  });
  if (!details.ok) throw new Error(details.error);

  const [{ data: openingHours, error: hrsErr }, { data: menuItems, error: menuErr }] =
    await Promise.all([
      supabaseAdmin.from("opening_hours").select("*").eq("restaurant_id", restaurant.id),
      supabaseAdmin
        .from("menu_items")
        .select("id, name, price_cents, available, sold_out")
        .eq("restaurant_id", restaurant.id),
    ]);
  if (hrsErr) throw new Error(hrsErr.message);
  if (menuErr) throw new Error(menuErr.message);

  const itemIds = (menuItems ?? []).map((m) => m.id);
  const { data: groups } = itemIds.length
    ? await supabaseAdmin.from("menu_option_groups").select("*").in("menu_item_id", itemIds)
    : { data: [] };
  const groupIds = (groups ?? []).map((g) => g.id);
  const { data: options } = groupIds.length
    ? await supabaseAdmin.from("menu_options").select("*").in("option_group_id", groupIds)
    : { data: [] };

  const requestedItems = resolveGhlOrderItems({
    requested: parsed.items,
    menuItems: menuItems ?? [],
    groups: groups ?? [],
    options: options ?? [],
  });
  const { items, subtotalCents } = buildOrderSnapshots({
    requested: requestedItems,
    menuItems: menuItems ?? [],
    groups: groups ?? [],
    options: options ?? [],
  });

  if (parsed.order_type === "delivery") {
    const addr = parsed.delivery_address?.trim() ?? "";
    const postcode = parsed.delivery_postcode?.trim() ?? "";
    if (!addr || !/^\d{4}$/.test(postcode)) {
      throw new Error(
        "A street address and 4-digit Australian postcode are required for delivery.",
      );
    }
    const { data: area } = await supabaseAdmin
      .from("delivery_areas")
      .select("postcode")
      .eq("restaurant_id", restaurant.id)
      .eq("postcode", postcode)
      .maybeSingle();
    if (!area) throw new Error(`Postcode ${postcode} is outside the delivery area.`);
    if (subtotalCents < restaurant.delivery_minimum_cents) {
      throw new Error(`Minimum delivery order is ${formatAud(restaurant.delivery_minimum_cents)}.`);
    }
  }

  const deliveryFeeCents = parsed.order_type === "delivery" ? restaurant.delivery_fee_cents : 0;
  const totalCents = subtotalCents + deliveryFeeCents;
  const resolvedRequestedAt = requireOrderTime(
    restaurant,
    openingHours ?? [],
    parsed.order_type,
    parsed.requested_at ?? null,
  );

  const callId = await ensureGhlCallRow({
    restaurantId: restaurant.id,
    providerCallId: parsed.call_id,
    customerPhone: details.phone,
    channel: parsed.channel,
  });

  const { data: order, error: orderErr } = await supabaseAdmin
    .from("orders")
    .insert({
      restaurant_id: restaurant.id,
      call_id: callId,
      order_type: parsed.order_type,
      customer_name: details.name,
      customer_phone: details.phone,
      delivery_address: parsed.order_type === "delivery" ? parsed.delivery_address!.trim() : null,
      delivery_suburb:
        parsed.order_type === "delivery" ? parsed.delivery_suburb?.trim() || null : null,
      delivery_postcode: parsed.order_type === "delivery" ? parsed.delivery_postcode!.trim() : null,
      requested_at: resolvedRequestedAt,
      notes: parsed.notes?.trim() ?? "",
      subtotal_cents: subtotalCents,
      delivery_fee_cents: deliveryFeeCents,
      total_cents: totalCents,
      source: "ai",
    })
    .select("*")
    .single();
  if (orderErr || !order) throw new Error(orderErr?.message ?? "Could not save order");

  const { error: itemsErr } = await supabaseAdmin.from("order_items").insert(
    items.map((item) => ({
      order_id: order.id,
      menu_item_id: item.menu_item_id,
      name: item.name,
      unit_price_cents: item.unit_price_cents,
      quantity: item.quantity,
      options: item.options,
      notes: item.notes,
      line_total_cents: item.line_total_cents,
    })),
  );
  if (itemsErr) {
    await supabaseAdmin.from("orders").delete().eq("id", order.id);
    throw new Error(itemsErr.message);
  }

  let payment: { url: string; expiresAt: string } | null = null;
  if (integration.send_twilio_sms) {
    const { sendOrderConfirmationText } = await import("@/lib/order-text.server");
    await sendOrderConfirmationText(order.id);
  } else {
    payment = await createOrderPaymentLink(order);
    if (payment) {
      await markPaymentLinkSent(order.id, payment.expiresAt);
    }
  }

  void emitGhlEvent(restaurant.id, "order.created", {
    order_id: order.id,
    order_number: order.order_number,
    order_type: order.order_type,
    status: order.status,
    payment_status: payment ? "link_sent" : order.payment_status,
    payment_url: payment?.url ?? null,
    payment_expires_at: payment?.expiresAt ?? null,
    customer_name: order.customer_name,
    customer_phone: order.customer_phone,
    total_cents: order.total_cents,
    total_aud: formatAud(order.total_cents),
    requested_at: order.requested_at,
    items,
  });

  return {
    ok: true,
    order_id: order.id,
    order_number: order.order_number,
    order_type: order.order_type,
    status: order.status,
    customer_name: order.customer_name,
    customer_phone: order.customer_phone,
    requested_at: order.requested_at,
    subtotal_cents: subtotalCents,
    delivery_fee_cents: deliveryFeeCents,
    total_cents: totalCents,
    total_aud: formatAud(totalCents),
    payment_url: payment?.url ?? null,
    payment_expires_at: payment?.expiresAt ?? null,
    items: items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      options: i.options.map((o) => o.name),
      line_total_aud: formatAud(i.line_total_cents),
    })),
  };
}

const ghlReservationSchema = z.object({
  customer_name: z.string().trim().min(1).max(120),
  customer_phone: z.string().trim().min(6).max(30),
  reservation_start: z.string().datetime({ offset: true }),
  party_size: z.coerce.number().int().min(1).max(100),
  customer_email: z.string().trim().email().max(200).or(z.literal("")).optional(),
  custom_answer: z.string().trim().max(1000).optional(),
  seating_area_id: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
  call_id: z.string().trim().max(120).optional(),
  caller_phone: z.string().trim().max(30).optional(),
  channel: ghlChannelSchema,
});

export async function createGhlReservation(restaurant: Restaurant, rawBody: unknown) {
  const parsed = ghlReservationSchema.parse(rawBody);
  if (restaurant.ai_paused) throw new Error("The restaurant's AI assistant is currently paused.");
  const { checkServiceAccess } = await import("@/lib/subscriptions.server");
  if (
    !restaurant.reservations_enabled ||
    !(await checkServiceAccess(restaurant.id, "reservations")).allowed
  ) {
    throw new Error("Table reservations are not enabled for this restaurant.");
  }

  const details = resolveCustomerDetails({
    name: parsed.customer_name,
    phone: parsed.customer_phone,
    callerNumber: parsed.caller_phone ?? null,
    nameRequired: true,
  });
  if (!details.ok) throw new Error(details.error);

  const customerEmail = parsed.customer_email?.trim() ?? "";
  const customAnswer = parsed.custom_answer?.trim() ?? "";
  if (restaurant.reservation_guest_email_required && !customerEmail) {
    throw new Error("A guest email address is required for reservations.");
  }
  if (restaurant.reservation_question_required && !customAnswer) {
    throw new Error(`Please answer: ${restaurant.reservation_custom_question}`);
  }

  const start = new Date(parsed.reservation_start);
  if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) {
    throw new Error("Choose a future reservation date and time.");
  }
  if (
    start.getTime() >
    advanceBookingCutoffMs(restaurant.timezone, restaurant.reservation_advance_days)
  ) {
    throw new Error(`Bookings open up to ${restaurant.reservation_advance_days} days ahead.`);
  }

  const [{ data: openingHours, error: hrsErr }, { data: specialDates }] = await Promise.all([
    supabaseAdmin.from("opening_hours").select("*").eq("restaurant_id", restaurant.id),
    supabaseAdmin.from("reservation_special_dates").select("*").eq("restaurant_id", restaurant.id),
  ]);
  if (hrsErr) throw new Error(hrsErr.message);

  validateAdvancedBooking({
    start: parsed.reservation_start,
    partySize: parsed.party_size,
    minPartySize: restaurant.reservation_min_party_size,
    maxPartySize: restaurant.reservation_max_party_size,
    noticeMinutes: restaurant.reservation_notice_minutes,
    timezone: restaurant.timezone,
    openingHours: openingHours ?? [],
    specialDates: specialDates ?? [],
  });

  const { windowStart, slotEnd } = getOverlapWindowBounds(
    start.toISOString(),
    restaurant.reservation_slot_minutes,
  );
  const effectiveSeatingAreaId = restaurant.reservation_seating_enabled
    ? (parsed.seating_area_id ?? null)
    : null;
  if (effectiveSeatingAreaId) {
    const { data: area, error: areaErr } = await supabaseAdmin
      .from("seating_areas")
      .select("capacity")
      .eq("restaurant_id", restaurant.id)
      .eq("id", effectiveSeatingAreaId)
      .eq("active", true)
      .maybeSingle();
    if (areaErr) throw new Error(areaErr.message);
    if (!area) throw new Error("That seating area is unavailable.");
    const { data: seated, error: seatedErr } = await supabaseAdmin
      .from("reservations")
      .select("party_size")
      .eq("restaurant_id", restaurant.id)
      .eq("seating_area_id", effectiveSeatingAreaId)
      .in("status", ["pending", "confirmed", "arrived"])
      .gt("reservation_start", windowStart)
      .lt("reservation_start", slotEnd);
    if (seatedErr) throw new Error(seatedErr.message);
    if (
      (seated ?? []).reduce((sum, r) => sum + r.party_size, 0) + parsed.party_size >
      area.capacity
    ) {
      throw new Error("That seating area does not have enough capacity.");
    }
  }
  const { data: existing, error: capErr } = await supabaseAdmin
    .from("reservations")
    .select("party_size")
    .eq("restaurant_id", restaurant.id)
    .in("status", ["pending", "confirmed", "arrived"])
    .gt("reservation_start", windowStart)
    .lt("reservation_start", slotEnd);
  if (capErr) throw new Error(capErr.message);

  const booked = (existing ?? []).reduce((sum, r) => sum + r.party_size, 0);
  if (booked + parsed.party_size > restaurant.reservation_capacity) {
    throw new Error("That time slot does not have enough capacity.");
  }

  const callId = await ensureGhlCallRow({
    restaurantId: restaurant.id,
    providerCallId: parsed.call_id,
    customerPhone: details.phone,
    channel: parsed.channel,
  });

  const { data: reservation, error: insertErr } = await supabaseAdmin
    .from("reservations")
    .insert({
      restaurant_id: restaurant.id,
      call_id: callId,
      customer_name: details.name,
      customer_phone: details.phone,
      customer_email: customerEmail,
      custom_answer: customAnswer,
      seating_area_id: effectiveSeatingAreaId,
      reservation_start: start.toISOString(),
      party_size: parsed.party_size,
      notes: parsed.notes?.trim() ?? "",
      source: "ai",
    })
    .select("*")
    .single();
  if (insertErr || !reservation) {
    throw new Error(insertErr?.message ?? "Could not save reservation");
  }

  const token = restaurant.reservation_self_service_enabled
    ? await issueBookingToken(reservation.id, reservation.reservation_start)
    : undefined;
  const manageUrl = token
    ? `${PHONE_PUBLIC_ORIGIN}/booking-manage?token=${encodeURIComponent(token)}`
    : null;

  void emitGhlEvent(restaurant.id, "reservation.created", {
    reservation_id: reservation.id,
    reservation_number: reservation.reservation_number,
    status: reservation.status,
    customer_name: reservation.customer_name,
    customer_phone: reservation.customer_phone,
    customer_email: reservation.customer_email,
    reservation_start: reservation.reservation_start,
    party_size: reservation.party_size,
    manage_url: manageUrl,
  });

  return {
    ok: true,
    reservation_id: reservation.id,
    reservation_number: reservation.reservation_number,
    status: reservation.status,
    reservation_start: reservation.reservation_start,
    party_size: reservation.party_size,
    manage_url: manageUrl,
  };
}

const ghlCallbackSchema = z.object({
  customer_name: z.string().trim().max(120).optional(),
  customer_phone: z.string().trim().min(6).max(30),
  reason: z.string().trim().min(2).max(1000),
  call_id: z.string().trim().max(120).optional(),
  caller_phone: z.string().trim().max(30).optional(),
  channel: ghlChannelSchema,
});

export async function createGhlCallback(restaurant: Restaurant, rawBody: unknown) {
  const parsed = ghlCallbackSchema.parse(rawBody);
  const details = resolveCustomerDetails({
    name: parsed.customer_name ?? "",
    phone: parsed.customer_phone,
    callerNumber: parsed.caller_phone ?? null,
    nameRequired: false,
  });
  if (!details.ok) throw new Error(details.error);

  const callId = await ensureGhlCallRow({
    restaurantId: restaurant.id,
    providerCallId: parsed.call_id,
    customerPhone: details.phone,
    channel: parsed.channel,
  });

  const { data: cb, error } = await supabaseAdmin
    .from("callback_requests")
    .insert({
      restaurant_id: restaurant.id,
      call_id: callId,
      customer_name: details.name,
      customer_phone: details.phone,
      reason: parsed.reason.trim(),
      status: "open",
    })
    .select("id")
    .single();
  if (error || !cb) throw new Error(error?.message ?? "Could not save callback request");
  return { ok: true, callback_id: cb.id };
}

const ghlCallLogSchema = z.object({
  call_id: z.string().trim().max(120).optional(),
  customer_phone: z.string().trim().max(30).optional(),
  transcript: z.string().max(50_000).optional(),
  summary: z.string().max(4000).optional(),
  outcome: z.enum(["completed", "transferred", "missed", "failed"]).default("completed"),
  usage_seconds: z.coerce.number().int().min(0).max(86400).optional(),
  started_at: z.string().datetime({ offset: true }).optional(),
  ended_at: z.string().datetime({ offset: true }).optional(),
  channel: ghlChannelSchema,
});

export async function recordGhlCallLog(restaurant: Restaurant, rawBody: unknown) {
  const parsed = ghlCallLogSchema.parse(rawBody);
  const providerId = parsed.call_id?.trim() || null;
  const callFields = ghlChannelCallFields(parsed.channel);

  const patch = {
    restaurant_id: restaurant.id,
    direction: "inbound",
    access_source: callFields.access_source,
    purpose: callFields.purpose,
    provider_call_id: providerId,
    customer_phone: parsed.customer_phone?.trim() || null,
    transcript: parsed.transcript ?? "",
    summary: parsed.summary ?? "",
    outcome: parsed.outcome,
    usage_seconds: parsed.usage_seconds ?? 0,
    ...(parsed.started_at ? { started_at: parsed.started_at } : {}),
    ended_at: parsed.ended_at ?? new Date().toISOString(),
  };

  if (providerId) {
    const { data: existing } = await supabaseAdmin
      .from("calls")
      .select("id")
      .eq("restaurant_id", restaurant.id)
      .eq("provider_call_id", providerId)
      .maybeSingle();
    if (existing?.id) {
      const { error } = await supabaseAdmin.from("calls").update(patch).eq("id", existing.id);
      if (error) throw new Error(error.message);
      return { ok: true, call_id: existing.id, updated: true };
    }
  }

  const { data: created, error } = await supabaseAdmin
    .from("calls")
    .insert(patch)
    .select("id")
    .single();
  if (error || !created) throw new Error(error?.message ?? "Could not save call log");
  return { ok: true, call_id: created.id, updated: false };
}
