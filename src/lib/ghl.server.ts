import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { extractAutoEnquiryReason, inferEnquiryType } from "@/lib/enquiry-rules";
import { resolveGhlOrderItems } from "@/lib/ghl-menu-match";
import { dispatchOrderCreatedToGhl, emitGhlEvent } from "@/lib/ghl-outbound.server";
import {
  ghlAvailabilitySchema,
  ghlCallLogSchema,
  ghlCallbackSchema,
  ghlOrderSchema,
  ghlReservationSchema,
  hasExplicitGhlChannel,
  type GhlChannel,
} from "@/lib/ghl-schemas";
import {
  DEFAULT_GHL_WIDGET_SCRIPT_URL,
  isValidGhlWidgetId,
  isValidGhlWidgetScriptUrl,
  type PublicGhlWebWidget,
} from "@/lib/ghl-widget";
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

export async function runGhlAvailabilityCheck(restaurant: Restaurant, rawBody: unknown) {
  const parsed = ghlAvailabilitySchema.parse(rawBody);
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

function ghlChannelCallFields(channel: GhlChannel = "phone") {
  if (channel === "web_call") {
    return { access_source: "browser" as const, purpose: "ghl_web_call" as const };
  }
  if (channel === "web_chat") {
    return { access_source: "browser" as const, purpose: "ghl_web_chat" as const };
  }
  return { access_source: "phone" as const, purpose: "ghl_voice" as const };
}

export type WebsiteWidgetStatus = {
  ready: boolean;
  mode: "ghl";
};

export async function getWebsiteWidgetStatusByRestaurantId(
  restaurantId: string,
): Promise<WebsiteWidgetStatus> {
  const { data } = await supabaseAdmin
    .from("restaurant_ghl_integrations")
    .select("enabled, web_widget_id")
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  const widgetId = (data?.web_widget_id ?? "").trim();
  const ready = Boolean(data?.enabled && isValidGhlWidgetId(widgetId));
  return { ready, mode: "ghl" };
}

export async function getPublicWidgetDelivery(
  slug: string,
): Promise<{ kind: "ghl"; widget: PublicGhlWebWidget } | { kind: "pending" }> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return { kind: "pending" };
  const { data: restaurant } = await supabaseAdmin
    .from("restaurants")
    .select("id")
    .eq("slug", cleanSlug)
    .maybeSingle();
  if (!restaurant?.id) return { kind: "pending" };

  const widget = await getPublicGhlWebWidgetByRestaurantId(restaurant.id);
  if (!widget) {
    return { kind: "pending" };
  }
  return { kind: "ghl", widget };
}

export async function getPublicGhlWebWidgetByRestaurantId(
  restaurantId: string,
): Promise<PublicGhlWebWidget | null> {
  const { data } = await supabaseAdmin
    .from("restaurant_ghl_integrations")
    .select("enabled, web_widget_id, web_widget_script_url")
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (!data?.enabled) return null;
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

export async function getPublicGhlWebWidget(slug: string): Promise<PublicGhlWebWidget | null> {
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

  let smsSent = false;
  if (integration.send_twilio_sms) {
    const { sendOrderConfirmationText } = await import("@/lib/order-text.server");
    const smsOutcome = await sendOrderConfirmationText(order.id);
    smsSent = smsOutcome.status === "sent";
  }

  const { payment, smsText } = await dispatchOrderCreatedToGhl({
    restaurant,
    order,
    items,
    channel: parsed.channel,
    forcePaymentLink: !smsSent,
  });

  return {
    ok: true,
    order_id: order.id,
    order_number: order.order_number,
    order_type: order.order_type,
    channel: parsed.channel,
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
    sms_text: smsText,
    items: items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      options: i.options.map((o) => o.name),
      line_total_aud: formatAud(i.line_total_cents),
    })),
  };
}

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

  const { sendGuestBookingEmail } = await import("@/lib/reservation-guest-email.server");
  await sendGuestBookingEmail({
    reservationId: reservation.id,
    reservationNumber: reservation.reservation_number,
    status: reservation.status,
    reservationStart: reservation.reservation_start,
    partySize: reservation.party_size,
    customerName: reservation.customer_name,
    customerEmail: reservation.customer_email,
    notes: reservation.notes,
    managementToken: token,
    restaurant,
  });

  await emitGhlEvent(restaurant.id, "reservation.created", {
    reservation_id: reservation.id,
    reservation_number: reservation.reservation_number,
    channel: parsed.channel,
    status: reservation.status,
    customer_name: reservation.customer_name,
    customer_phone: reservation.customer_phone,
    customer_email: reservation.customer_email,
    reservation_start: reservation.reservation_start,
    party_size: reservation.party_size,
    manage_url: manageUrl,
  });

  const message =
    reservation.status === "pending"
      ? `Reservation request ${reservation.reservation_number} is saved and awaiting restaurant approval.${manageUrl ? ` Exact manage_url (copy verbatim, do not alter): ${manageUrl}` : ""}`
      : `Reservation ${reservation.reservation_number} is confirmed.${manageUrl ? ` Exact manage_url (copy verbatim, do not alter): ${manageUrl}` : ""}`;

  return {
    ok: true,
    reservation_id: reservation.id,
    reservation_number: reservation.reservation_number,
    channel: parsed.channel,
    status: reservation.status,
    reservation_start: reservation.reservation_start,
    party_size: reservation.party_size,
    manage_url: manageUrl,
    message,
  };
}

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
      enquiry_type: inferEnquiryType(parsed.reason),
      status: "new",
      auto_resolved: false,
    })
    .select("id")
    .single();
  if (error || !cb) throw new Error(error?.message ?? "Could not save callback request");
  return { ok: true, callback_id: cb.id };
}

export async function recordGhlCallLog(restaurant: Restaurant, rawBody: unknown) {
  const parsed = ghlCallLogSchema.parse(rawBody);
  const providerId = parsed.call_id?.trim() || null;
  const callFields = ghlChannelCallFields(parsed.channel);
  const explicitChannel = hasExplicitGhlChannel(rawBody);
  const customerPhone = parsed.customer_phone?.trim() || null;

  let matchedCall: {
    id: string;
    transcript: string;
    summary: string;
    started_at: string;
  } | null = null;

  if (providerId) {
    const { data: existing } = await supabaseAdmin
      .from("calls")
      .select("id, transcript, summary, started_at")
      .eq("restaurant_id", restaurant.id)
      .eq("provider_call_id", providerId)
      .maybeSingle();
    if (existing?.id) matchedCall = existing;
  }

  // Fallback for GHL workflows (e.g. Transcript Generated) that omit {{call.id}}: match recent call for the same phone.
  if (!matchedCall && customerPhone) {
    const cutoffIso = new Date(Date.now() - 30 * 60_000).toISOString();
    const { data: recentRows } = await supabaseAdmin
      .from("calls")
      .select("id, transcript, summary, started_at")
      .eq("restaurant_id", restaurant.id)
      .eq("customer_phone", customerPhone)
      .gte("created_at", cutoffIso)
      .order("created_at", { ascending: false })
      .limit(5);
    matchedCall = recentRows?.find((row) => !row.transcript?.trim()) ?? recentRows?.[0] ?? null;
  }

  const nextTranscript = parsed.transcript?.trim() ?? "";
  const nextSummary = parsed.summary?.trim() ?? "";
  let savedCallId: string;
  let startedAtForRecording: string | null = parsed.started_at ?? null;
  let updated = false;

  if (matchedCall) {
    const updatePatch = {
      ...(explicitChannel
        ? { access_source: callFields.access_source, purpose: callFields.purpose }
        : {}),
      ...(customerPhone ? { customer_phone: customerPhone } : {}),
      ...(nextTranscript || !matchedCall.transcript ? { transcript: nextTranscript } : {}),
      ...(nextSummary || !matchedCall.summary ? { summary: nextSummary } : {}),
      outcome: parsed.outcome,
      ...(parsed.usage_seconds ? { usage_seconds: parsed.usage_seconds } : {}),
      ...(parsed.started_at ? { started_at: parsed.started_at } : {}),
      ended_at: parsed.ended_at ?? new Date().toISOString(),
    };
    const { error } = await supabaseAdmin
      .from("calls")
      .update(updatePatch)
      .eq("id", matchedCall.id);
    if (error) throw new Error(error.message);
    savedCallId = matchedCall.id;
    startedAtForRecording = startedAtForRecording ?? matchedCall.started_at;
    updated = true;
  } else {
    const insertPatch = {
      restaurant_id: restaurant.id,
      direction: "inbound",
      access_source: callFields.access_source,
      purpose: callFields.purpose,
      provider_call_id: providerId,
      customer_phone: customerPhone,
      transcript: nextTranscript,
      summary: nextSummary,
      outcome: parsed.outcome,
      usage_seconds: parsed.usage_seconds ?? 0,
      ...(parsed.started_at ? { started_at: parsed.started_at } : {}),
      ended_at: parsed.ended_at ?? new Date().toISOString(),
    };

    const { data: created, error } = await supabaseAdmin
      .from("calls")
      .insert(insertPatch)
      .select("id, started_at")
      .single();
    if (error || !created) throw new Error(error?.message ?? "Could not save call log");
    savedCallId = created.id;
    startedAtForRecording = startedAtForRecording ?? created.started_at;
  }

  let hasRecording = Boolean(parsed.recording_url);
  if (parsed.recording_url) {
    const { saveExternalCallRecording } = await import("@/lib/call-recordings.server");
    await saveExternalCallRecording({
      restaurantId: restaurant.id,
      callId: savedCallId,
      startedAt: startedAtForRecording,
      recordingUrl: parsed.recording_url,
      durationSeconds: parsed.usage_seconds || null,
    });
  } else {
    const synced = await syncCallFromGhlRest(savedCallId).catch((err) => {
      console.error("Post-call GHL sync failed:", err instanceof Error ? err.message : err);
      return null;
    });
    if (synced?.hasRecording) {
      hasRecording = true;
    }
  }

  await maybeCaptureGeneralEnquiry(savedCallId);

  return {
    ok: true,
    call_id: savedCallId,
    updated,
    has_recording: hasRecording,
  };
}

/**
 * Records a standalone Q&A interaction (e.g. opening hours, dish availability) as a solved
 * or unsolved enquiry when a call/chat produced no order, reservation, or callback request.
 */
async function maybeCaptureGeneralEnquiry(callId: string): Promise<void> {
  try {
    const { data: call } = await supabaseAdmin
      .from("calls")
      .select("id, restaurant_id, direction, customer_phone, summary, transcript, outcome")
      .eq("id", callId)
      .maybeSingle();
    if (!call || call.direction === "test") return;

    const reason = extractAutoEnquiryReason({
      summary: call.summary,
      transcript: call.transcript,
    });
    if (!reason) return;

    const [orderRes, resRes, cbRes] = await Promise.all([
      supabaseAdmin.from("orders").select("id").eq("call_id", call.id).limit(1),
      supabaseAdmin.from("reservations").select("id").eq("call_id", call.id).limit(1),
      supabaseAdmin.from("callback_requests").select("id").eq("call_id", call.id).limit(1),
    ]);
    if (orderRes.data?.length || resRes.data?.length || cbRes.data?.length) return;

    const solved = call.outcome === "completed";
    await supabaseAdmin.from("callback_requests").insert({
      restaurant_id: call.restaurant_id,
      call_id: call.id,
      customer_name: "",
      customer_phone: call.customer_phone ?? "",
      reason,
      enquiry_type: inferEnquiryType(reason),
      status: solved ? "closed" : "new",
      auto_resolved: solved,
      resolved_at: solved ? new Date().toISOString() : null,
    });
  } catch (err) {
    console.error("Auto enquiry capture skipped:", err instanceof Error ? err.message : err);
  }
}

/**
 * Pulls the latest Voice AI transcript + .wav recording OR Conversation AI chat thread
 * directly from GoHighLevel's REST API using the restaurant's saved sub-account credentials.
 */
export async function syncCallFromGhlRest(
  callId: string,
  options?: { throwIfUnconfigured?: boolean },
): Promise<{
  synced: boolean;
  reason?: string;
  hasTranscript: boolean;
  hasRecording: boolean;
  recordingId: string | null;
}> {
  const { data: call, error: callErr } = await supabaseAdmin
    .from("calls")
    .select(
      "id, restaurant_id, access_source, purpose, provider_call_id, customer_phone, started_at, transcript, summary, usage_seconds",
    )
    .eq("id", callId)
    .maybeSingle();
  if (callErr || !call) {
    throw new Error("Call record not found.");
  }

  const { data: integration } = await supabaseAdmin
    .from("restaurant_ghl_integrations")
    .select("location_id, private_integration_token")
    .eq("restaurant_id", call.restaurant_id)
    .maybeSingle();

  const locationId = integration?.location_id?.trim() ?? "";
  const token = integration?.private_integration_token?.trim() ?? "";
  if (!locationId || !token) {
    if (options?.throwIfUnconfigured) {
      throw new Error(
        "GoHighLevel Location ID and Private Integration Token are not configured yet.",
      );
    }
    return {
      synced: false,
      reason: "not_configured",
      hasTranscript: Boolean(call.transcript),
      hasRecording: false,
      recordingId: null,
    };
  }

  const { data: existingRecordings } = await supabaseAdmin
    .from("call_recordings")
    .select("id, status")
    .eq("call_id", call.id);
  const readyRecording = (existingRecordings ?? []).find((r) => r.status === "ready");
  const alreadyHasRecording = Boolean(readyRecording);

  try {
    if (call.purpose === "ghl_web_chat") {
      const { fetchGhlChatThreadTranscript } = await import("@/lib/ghl-api.server");
      const chat = await fetchGhlChatThreadTranscript({
        locationId,
        token,
        contactId: call.provider_call_id,
        customerPhone: call.customer_phone,
        startedAt: call.started_at,
      });

      if (!chat) {
        return {
          synced: false,
          reason: "no_chat_found",
          hasTranscript: Boolean(call.transcript),
          hasRecording: false,
          recordingId: null,
        };
      }

      await supabaseAdmin
        .from("calls")
        .update({
          transcript: chat.transcript || call.transcript,
          summary: chat.summary || call.summary,
        })
        .eq("id", call.id);

      await supabaseAdmin
        .from("restaurant_ghl_integrations")
        .update({ last_sync_at: new Date().toISOString(), last_sync_error: null })
        .eq("restaurant_id", call.restaurant_id);

      await maybeCaptureGeneralEnquiry(call.id);

      return {
        synced: true,
        hasTranscript: Boolean(chat.transcript),
        hasRecording: false,
        recordingId: null,
      };
    }

    const { fetchGhlVoiceCallLog, fetchGhlRecordingAudio } = await import("@/lib/ghl-api.server");
    const log = await fetchGhlVoiceCallLog({
      locationId,
      token,
      callId: call.provider_call_id,
      customerPhone: call.customer_phone,
      startedAt: call.started_at,
    });

    if (!log) {
      return {
        synced: false,
        reason: "no_voice_log_found",
        hasTranscript: Boolean(call.transcript),
        hasRecording: alreadyHasRecording,
        recordingId: readyRecording?.id ?? null,
      };
    }

    const nextTranscript = log.transcript || call.transcript;
    const nextSummary = log.summary || call.summary;
    const nextDuration = log.durationSeconds ?? call.usage_seconds;

    await supabaseAdmin
      .from("calls")
      .update({
        provider_call_id: call.provider_call_id || log.id,
        transcript: nextTranscript,
        summary: nextSummary,
        ...(nextDuration !== null && nextDuration !== undefined
          ? { usage_seconds: nextDuration }
          : {}),
      })
      .eq("id", call.id);

    let hasRecording = alreadyHasRecording;
    let recordingId: string | null = readyRecording?.id ?? null;
    if (log.messageId && !alreadyHasRecording) {
      const audio = await fetchGhlRecordingAudio({
        locationId,
        messageId: log.messageId,
        token,
      });
      const { saveGhlAudioBufferRecording } = await import("@/lib/call-recordings.server");
      recordingId = await saveGhlAudioBufferRecording({
        restaurantId: call.restaurant_id,
        callId: call.id,
        startedAt: call.started_at,
        buffer: audio.buffer,
        contentType: audio.contentType,
        durationSeconds: nextDuration,
      });
      hasRecording = Boolean(recordingId);
    }

    await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .update({ last_sync_at: new Date().toISOString(), last_sync_error: null })
      .eq("restaurant_id", call.restaurant_id);

    await maybeCaptureGeneralEnquiry(call.id);

    return {
      synced: true,
      hasTranscript: Boolean(nextTranscript),
      hasRecording,
      recordingId,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "GHL sync failed";
    await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .update({ last_sync_error: message.slice(0, 300) })
      .eq("restaurant_id", call.restaurant_id);
    throw error;
  }
}
