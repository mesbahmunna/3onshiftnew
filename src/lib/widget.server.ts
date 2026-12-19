import type {
  ResponsesRequest,
  ResponsesResponseByModel,
} from "./ai-types";
import { directResponse as streamResponse } from "./openai-direct.server";
import { assistantGuidanceBlock } from "./agent-prompt";
import { logReplyUsage } from "./ai-usage";
import { requireOrderTime } from "./order-timing";
import {
  RECEPTIONIST_MODEL,
  receptionistOrderRules,
  receptionistClockLine,
  expandMenuCodes,
  loadReceptionistData,
  receptionistTools,
  runReceptionistToolForModel,
  RECEPTIONIST_ACCURACY_RULES,
  type ReceptionistData,
} from "./receptionist-data.server";
import {
  advanceBookingCutoffMs,
  getClosedDays,
  getOverlapWindowBounds,
  zonedDateTimeToUtc,
} from "./restaurant-rules";
import { resolveVoiceConfig } from "./voice-config";
import type { VoiceToolContext } from "./voice-tools";
import { computeAvailableSlots } from "./widget-booking";
import { bookingHoursForDate, validateAdvancedBooking } from "./reservation-rules";
import { issueBookingToken } from "./reservation-management.server";
import {
  buildOrderSnapshots,
  type OrderItemSnapshot,
  type RequestedOrderItem,
} from "./widget-order";
import { formatChatGreeting } from "./widget-theme";

const MODEL = RECEPTIONIST_MODEL;
type BackendRequest = Extract<ResponsesRequest, { model: typeof MODEL }>;
type BackendInput = Exclude<BackendRequest["input"], string | undefined>;
type BackendMessage = BackendInput[number];

const openBookingPickerTool = {
  type: "function" as const,
  name: "open_booking_picker",
  description:
    "Show the interactive calendar and time-slot selector in the chat so the visitor can pick a date, time, party size, and enter their details to book a table.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  strict: true,
};

const openOrderFormTool = {
  type: "function" as const,
  name: "open_order_form",
  description:
    "Show the interactive order checkout form in the chat once the visitor has chosen their menu items (and any required options). Do NOT ask the visitor for their name, phone, pickup/delivery choice, or address in text—open this form instead.",
  parameters: {
    type: "object",
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            menu_item_id: { type: "string" },
            quantity: { type: "integer" },
            option_ids: { type: "array", items: { type: "string" } },
            notes: { type: "string" },
          },
          required: ["menu_item_id", "quantity"],
          additionalProperties: false,
        },
      },
    },
    required: ["items"],
    additionalProperties: false,
  },
  strict: false,
};

export type WidgetOrderDraft = {
  items: OrderItemSnapshot[];
  subtotalCents: number;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  deliveryFeeCents: number;
  deliveryMinimumCents: number;
  pickupPrepMinutes: number;
  deliveryEtaMinutes: number;
};

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function getPublicWidgetRestaurant(slug: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: restaurant, error } = await supabaseAdmin
    .from("restaurants")
    .select(
      "id, name, slug, created_by, ai_paused, receptionist_name, greeting, cuisine_type, suburb, state, timezone, voice, pickup_enabled, delivery_enabled, reservations_enabled, reservation_max_party_size, reservation_advance_days, reservation_slot_minutes, reservation_capacity, reservation_min_party_size, reservation_notice_minutes, reservation_requires_approval, reservation_custom_question, reservation_question_required, reservation_guest_email_required, reservation_self_service_enabled, reservation_seating_enabled",
    )
    .eq("slug", slug)
    .maybeSingle();

  if (error || !restaurant) return null;

  // Plan access is decided here once, so every website path sees the same answer.
  const { checkServiceAccess } = await import("@/lib/subscriptions.server");
  const { getPublicGhlWebWidgetByRestaurantId } = await import("@/lib/ghl.server");
  const [bookingAccess, widgetAccess, ghlWebWidget] = await Promise.all([
    checkServiceAccess(restaurant.id, "reservations"),
    checkServiceAccess(restaurant.id, "website_widget"),
    getPublicGhlWebWidgetByRestaurantId(restaurant.id),
  ]);
  if (!bookingAccess.allowed) restaurant.reservations_enabled = false;

  const { data: openingHours } = await supabaseAdmin
    .from("opening_hours")
    .select("*")
    .eq("restaurant_id", restaurant.id);

  const [areas, dates] = await Promise.all([
    supabaseAdmin.from("seating_areas").select("id, name, capacity").eq("restaurant_id", restaurant.id).eq("active", true).order("name"),
    supabaseAdmin.from("reservation_special_dates").select("date, is_closed, open_time, close_time").eq("restaurant_id", restaurant.id).order("date"),
  ]);
  if (areas.error || dates.error) throw new Error("Could not load booking settings");
  const closedDays = getClosedDays(openingHours ?? []);

  const voiceCfg = resolveVoiceConfig(restaurant.voice);
  return {
    ...restaurant,
    widgetAllowed: widgetAccess.allowed,
    ghlWebWidget,
    closedDays,
    seatingAreas: restaurant.reservation_seating_enabled ? areas.data : [],
    specialDates: dates.data,
    languageLabel: voiceCfg.languageLabel,
    greetingText: formatChatGreeting(restaurant.name, restaurant.greeting),
    talkGreetingText:
      restaurant.greeting?.trim() ||
      `Thanks for calling ${restaurant.name}. How can I help you today?`,
  };
}

export async function getPublicWidgetAvailability(slug: string, date: string, partySize?: number, seatingAreaId?: string) {
  const restaurant = await getPublicWidgetRestaurant(slug);
  if (!restaurant) throw new Error("Restaurant not found");
  if (!restaurant.reservations_enabled) {
    return { slots: [], reservationsEnabled: false };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { slots: [], reservationsEnabled: true };
  }

  if (partySize !== undefined && (partySize < restaurant.reservation_min_party_size || partySize > restaurant.reservation_max_party_size)) return { slots: [], reservationsEnabled: true };
  const area = seatingAreaId ? restaurant.seatingAreas.find((row) => row.id === seatingAreaId) : undefined;
  if (seatingAreaId && !area) throw new Error("That seating area is unavailable");
  const durationMs = Math.max(15, restaurant.reservation_slot_minutes || 60) * 60_000;
  const dayStartMs = new Date(zonedDateTimeToUtc(`${date}T00:00`, restaurant.timezone)).getTime();
  const dayEndMs = new Date(zonedDateTimeToUtc(`${date}T23:59`, restaurant.timezone)).getTime();
  const queryStart = new Date(dayStartMs - durationMs).toISOString();
  const queryEnd = new Date(dayEndMs + durationMs + 60_000).toISOString();

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [{ data: openingHours, error: hrsErr }, { data: reservations, error: resErr }] =
    await Promise.all([
      supabaseAdmin
        .from("opening_hours")
        .select("*")
        .eq("restaurant_id", restaurant.id)
        .order("day_of_week"),
      supabaseAdmin
        .from("reservations")
        .select("reservation_start, party_size, seating_area_id")
        .eq("restaurant_id", restaurant.id)
        .in("status", ["pending", "confirmed", "arrived"])
        .gt("reservation_start", queryStart)
        .lt("reservation_start", queryEnd),
    ]);

  if (hrsErr) throw new Error(hrsErr.message);
  if (resErr) throw new Error(resErr.message);

  const slots = computeAvailableSlots({
    date,
    timezone: restaurant.timezone,
    openingHours: bookingHoursForDate(date, openingHours ?? [], restaurant.specialDates),
    noticeMinutes: restaurant.reservation_notice_minutes,
    slotMinutes: restaurant.reservation_slot_minutes,
    capacity: restaurant.reservation_capacity,
    advanceDays: restaurant.reservation_advance_days,
    existingReservations: reservations ?? [],
    partySize,
  });
  if (area) {
    const areaSlots = computeAvailableSlots({ date, timezone: restaurant.timezone,
      openingHours: bookingHoursForDate(date, openingHours ?? [], restaurant.specialDates),
      noticeMinutes: restaurant.reservation_notice_minutes, slotMinutes: restaurant.reservation_slot_minutes,
      capacity: area.capacity, advanceDays: restaurant.reservation_advance_days,
      existingReservations: (reservations ?? []).filter((row) => row.seating_area_id === area.id), partySize });
    return { slots: slots.flatMap((slot) => { const match = areaSlots.find((row) => row.iso === slot.iso); return match ? [{ ...slot, remainingCapacity: Math.min(slot.remainingCapacity, match.remainingCapacity) }] : []; }), reservationsEnabled: true };
  }
  return { slots, reservationsEnabled: true };
}

export async function createPublicWidgetBooking(input: {
  slug: string;
  callId?: string | undefined;
  reservationStart: string;
  partySize: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | undefined;
  customAnswer?: string | undefined;
  seatingAreaId?: string | undefined;
  notes?: string | undefined;
}) {
  const restaurant = await getPublicWidgetRestaurant(input.slug);
  if (!restaurant) throw new Error("Restaurant not found");
  if (!restaurant.reservations_enabled || (Boolean(input.callId) && restaurant.ai_paused)) {
    throw new Error("Table reservations are not currently available.");
  }

  const start = new Date(input.reservationStart);
  if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) {
    throw new Error("Please select a future date and time.");
  }
  if (
    start.getTime() >
    advanceBookingCutoffMs(restaurant.timezone, restaurant.reservation_advance_days)
  ) {
    throw new Error(`Bookings open up to ${restaurant.reservation_advance_days} days ahead.`);
  }
  if (input.partySize < 1 || input.partySize > restaurant.reservation_max_party_size) {
    throw new Error(`Online bookings allow 1 to ${restaurant.reservation_max_party_size} guests.`);
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: openingHours, error: hrsErr } = await supabaseAdmin
    .from("opening_hours")
    .select("*")
    .eq("restaurant_id", restaurant.id)
    .order("day_of_week");
  if (hrsErr) throw new Error(hrsErr.message);

  validateAdvancedBooking({ start: input.reservationStart, partySize: input.partySize,
    minPartySize: restaurant.reservation_min_party_size, maxPartySize: restaurant.reservation_max_party_size,
    noticeMinutes: restaurant.reservation_notice_minutes, timezone: restaurant.timezone,
    openingHours: openingHours ?? [], specialDates: restaurant.specialDates });

  const { windowStart, slotEnd } = getOverlapWindowBounds(
    start.toISOString(),
    restaurant.reservation_slot_minutes,
  );
  const { data: existing, error: capErr } = await supabaseAdmin
    .from("reservations")
    .select("reservation_start, party_size")
    .eq("restaurant_id", restaurant.id)
    .in("status", ["pending", "confirmed", "arrived"])
    .gt("reservation_start", windowStart)
    .lt("reservation_start", slotEnd);
  if (capErr) throw new Error(capErr.message);

  const booked = (existing ?? []).reduce((sum, r) => sum + r.party_size, 0);
  if (booked + input.partySize > restaurant.reservation_capacity) {
    throw new Error("That time slot no longer has enough seats remaining.");
  }

  let validCallId: string | null = null;
  if (input.callId) {
    const { data: callRow } = await supabaseAdmin
      .from("calls")
      .select("id")
      .eq("id", input.callId)
      .eq("restaurant_id", restaurant.id)
      .maybeSingle();
    if (callRow) validCallId = callRow.id;
  }

  const { data: reservation, error: insertErr } = await supabaseAdmin
    .from("reservations")
    .insert({
      restaurant_id: restaurant.id,
      call_id: validCallId,
      customer_name: input.customerName.trim(),
      customer_phone: input.customerPhone.trim(),
      customer_email: input.customerEmail?.trim() ?? "",
      custom_answer: input.customAnswer?.trim() ?? "",
      seating_area_id: restaurant.reservation_seating_enabled ? input.seatingAreaId ?? null : null,
      reservation_start: start.toISOString(),
      party_size: input.partySize,
      notes: input.notes?.trim() ?? "",
      source: "ai",
    })
    .select("id, reservation_number, reservation_start, party_size, customer_name, status")
    .single();

  if (insertErr || !reservation) {
    throw new Error(insertErr?.message ?? "Could not save reservation");
  }

  const managementToken = restaurant.reservation_self_service_enabled
    ? await issueBookingToken(reservation.id, reservation.reservation_start) : undefined;
  const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
  void emitGhlEvent(restaurant.id, "reservation.created", {
    reservation_id: reservation.id,
    reservation_number: reservation.reservation_number,
    status: reservation.status,
    customer_name: reservation.customer_name,
    customer_phone: input.customerPhone.trim(),
    customer_email: input.customerEmail?.trim() ?? "",
    reservation_start: reservation.reservation_start,
    party_size: reservation.party_size,
  });
  return { ...reservation, managementToken };
}

async function resolveRestaurantOrderItems(restaurantId: string, requested: RequestedOrderItem[]) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: menuItems, error: menuErr } = await supabaseAdmin
    .from("menu_items")
    .select("id, name, price_cents, available, sold_out")
    .eq("restaurant_id", restaurantId);
  if (menuErr) throw new Error(menuErr.message);

  const itemIds = requested.map((r) => r.menu_item_id);
  const { data: groups, error: groupErr } = itemIds.length
    ? await supabaseAdmin.from("menu_option_groups").select("*").in("menu_item_id", itemIds)
    : { data: [], error: null };
  if (groupErr) throw new Error(groupErr.message);

  const groupIds = (groups ?? []).map((g) => g.id);
  const { data: options, error: optErr } = groupIds.length
    ? await supabaseAdmin.from("menu_options").select("*").in("option_group_id", groupIds)
    : { data: [], error: null };
  if (optErr) throw new Error(optErr.message);

  return buildOrderSnapshots({
    requested,
    menuItems: menuItems ?? [],
    groups: groups ?? [],
    options: options ?? [],
  });
}

export async function createPublicWidgetOrder(input: {
  slug: string;
  callId?: string | undefined;
  orderType: "pickup" | "delivery";
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string | undefined;
  deliverySuburb?: string | undefined;
  deliveryPostcode?: string | undefined;
  requestedAtLocal?: string | null | undefined;
  notes?: string | undefined;
  items: RequestedOrderItem[];
}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: restaurant, error: restErr } = await supabaseAdmin
    .from("restaurants")
    .select(
      "id, name, timezone, ai_paused, pickup_enabled, delivery_enabled, delivery_fee_cents, delivery_minimum_cents, pickup_preparation_minutes, pickup_notice_minutes, delivery_eta_minutes",
    )
    .eq("slug", input.slug)
    .maybeSingle();

  if (restErr || !restaurant) throw new Error("Restaurant not found");
  const { data: openingHours, error: hoursErr } = await supabaseAdmin
    .from("opening_hours")
    .select("*")
    .eq("restaurant_id", restaurant.id);
  if (hoursErr) throw new Error(hoursErr.message);

  if (restErr || !restaurant) throw new Error("Restaurant not found");
  if (restaurant.ai_paused) throw new Error("Ordering is currently paused.");
  const { checkServiceAccess } = await import("@/lib/subscriptions.server");
  if (!(await checkServiceAccess(restaurant.id, "website_widget")).allowed) {
    throw new Error("Online ordering is not available for this restaurant.");
  }
  if (input.orderType === "pickup" && !restaurant.pickup_enabled) {
    throw new Error("Pickup ordering is not available right now.");
  }
  if (input.orderType === "delivery" && !restaurant.delivery_enabled) {
    throw new Error("Delivery ordering is not available right now.");
  }
  if (!input.items.length) throw new Error("Please select at least one item.");

  const { items, subtotalCents } = await resolveRestaurantOrderItems(restaurant.id, input.items);

  if (input.orderType === "delivery") {
    if (!input.deliveryAddress?.trim() || !/^\d{4}$/.test(input.deliveryPostcode?.trim() ?? "")) {
      throw new Error("Enter a valid street address and 4-digit postcode for delivery.");
    }
    const { data: area, error: areaErr } = await supabaseAdmin
      .from("delivery_areas")
      .select("postcode")
      .eq("restaurant_id", restaurant.id)
      .eq("postcode", input.deliveryPostcode!.trim())
      .maybeSingle();
    if (areaErr) throw new Error(areaErr.message);
    if (!area) {
      throw new Error(`Sorry, we don't currently deliver to postcode ${input.deliveryPostcode}.`);
    }
    if (subtotalCents < restaurant.delivery_minimum_cents) {
      throw new Error(
        `Minimum delivery order is $${(restaurant.delivery_minimum_cents / 100).toFixed(2)}.`,
      );
    }
  }

  const deliveryFeeCents = input.orderType === "delivery" ? restaurant.delivery_fee_cents : 0;
  const totalCents = subtotalCents + deliveryFeeCents;

  const resolvedRequestedAt = requireOrderTime(restaurant, openingHours ?? [], input.orderType, input.requestedAtLocal ?? null);

  let validCallId: string | null = null;
  if (input.callId) {
    const { data: callRow } = await supabaseAdmin
      .from("calls")
      .select("id")
      .eq("id", input.callId)
      .eq("restaurant_id", restaurant.id)
      .maybeSingle();
    if (callRow) validCallId = callRow.id;
  }

  const { data: order, error: orderErr } = await supabaseAdmin
    .from("orders")
    .insert({
      restaurant_id: restaurant.id,
      call_id: validCallId,
      order_type: input.orderType,
      customer_name: input.customerName.trim(),
      customer_phone: input.customerPhone.trim(),
      delivery_address: input.orderType === "delivery" ? input.deliveryAddress!.trim() : null,
      delivery_suburb:
        input.orderType === "delivery" ? (input.deliverySuburb?.trim() ?? null) : null,
      delivery_postcode: input.orderType === "delivery" ? input.deliveryPostcode!.trim() : null,
      requested_at: resolvedRequestedAt,
      notes: input.notes?.trim() ?? "",
      subtotal_cents: subtotalCents,
      delivery_fee_cents: deliveryFeeCents,
      total_cents: totalCents,
      source: "ai",
    })
    .select("id, order_number, order_type, requested_at, total_cents, customer_name, status")
    .single();

  if (orderErr || !order) throw new Error(orderErr?.message ?? "Could not place order");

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

  const { sendOrderConfirmationText } = await import("@/lib/order-text.server");
  await sendOrderConfirmationText(order.id);
  const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
  void emitGhlEvent(restaurant.id, "order.created", {
    order_id: order.id,
    order_number: order.order_number,
    order_type: order.order_type,
    status: order.status,
    customer_name: order.customer_name,
    customer_phone: input.customerPhone.trim(),
    total_cents: order.total_cents,
    requested_at: order.requested_at,
    items,
  });
  return order;
}

export async function createPublicWidgetTalkSession(slug: string) {
  const restaurant = await getPublicWidgetRestaurant(slug);
  if (!restaurant) throw new Error("Restaurant not found");
  if (restaurant.ai_paused) throw new Error("The AI assistant is currently paused.");
  if (!restaurant.widgetAllowed) throw new Error("The AI assistant is not available for this restaurant.");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: call, error: callError } = await supabaseAdmin
    .from("calls")
    .insert({
      restaurant_id: restaurant.id,
      direction: "inbound",
      access_source: "browser",
      purpose: "website_widget",
      outcome: "in_progress",
    })
    .select("id")
    .single();
  if (callError || !call) throw new Error(callError?.message ?? "Could not start web call");

  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  const token = Array.from(random, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const tokenHash = await sha256(token);

  const { error: tokenError } = await supabaseAdmin.from("voice_access_tokens").insert({
    token_hash: tokenHash,
    user_id: restaurant.created_by,
    restaurant_id: restaurant.id,
    call_id: call.id,
    expires_at: new Date(Date.now() + 90_000).toISOString(),
  });
  if (tokenError) throw new Error(tokenError.message);

  return { token, callId: call.id };
}

export function chatInstructions(data: ReceptionistData) {
  const r = data.restaurant;
  const voiceCfg = resolveVoiceConfig(r.voice);
  const hours = data.openingHours
    .map(
      (h) =>
        `day ${h.day_of_week} (0 = Sunday): ${
          h.is_closed
            ? "closed"
            : `${h.open_time}–${h.close_time}${
                h.second_open_time ? ` and ${h.second_open_time}–${h.second_close_time}` : ""
              }`
        }`,
    )
    .join("; ");

  const langRule = voiceCfg.autoSwitchLanguage
    ? `Reply in warm, natural ${voiceCfg.instructionName} by default, or match the visitor's language if they write in another language.`
    : `Reply in warm, natural ${voiceCfg.instructionName}.`;

  return `You are ${r.receptionist_name}, the live website text chat assistant for ${r.name} in Australia.
You are in a website text chat (not a phone call): never say "thanks for calling" or refer to calling unless the visitor asks for your phone number.
${langRule} Keep replies concise, friendly, and clear.
Restaurant facts: address ${r.address_line1}, ${r.suburb} ${r.state} ${r.postcode}; cuisine ${r.cuisine_type}; ${r.description}
Opening hours: ${hours || "not supplied"}.
Common questions: ${JSON.stringify(r.common_questions)}
Services: pickup ${r.pickup_enabled}; delivery ${r.delivery_enabled}; reservations ${r.reservations_enabled}.
Rules: pickup preparation ${r.pickup_preparation_minutes} minutes; delivery fee ${r.delivery_fee_cents} cents; delivery minimum ${r.delivery_minimum_cents} cents; largest online booking ${r.reservation_max_party_size} guests; bookings open up to ${r.reservation_advance_days} days ahead (${r.reservation_slot_minutes}-minute reservation slots); approved allergen wording: ${r.allergen_policy}
Current menu and exact tool IDs:
${data.menuText}
Never invent prices, ingredients, allergen assurances or availability.
${receptionistOrderRules(r)}
${RECEPTIONIST_ACCURACY_RULES}
${assistantGuidanceBlock(data.sharedInstructions, r.agent_prompt)}
To order: once the visitor tells you which items they want (and answers any required size/choice options if applicable), call open_order_form immediately with the exact menu_item_id(s), quantity, and option_ids so the interactive checkout & contact form appears below. Do NOT ask them to type their name, phone, pickup/delivery choice, or address in text.
${
  r.reservations_enabled
    ? "To book a table: whenever the visitor wants to book a table and has not already supplied all booking details (name, phone, date/time, party size), call open_booking_picker immediately and ask them to pick a date and time below—do NOT ask them to type out name, phone, date, time, and guest count in text."
    : ""
}
Booking rules: minimum party ${r.reservation_min_party_size}; notice ${r.reservation_notice_minutes} minutes; approval required ${r.reservation_requires_approval}. Guest email required ${r.reservation_guest_email_required}. Custom question: ${r.reservation_custom_question || "none"}; answer required ${r.reservation_question_required}. Collect required guest email and custom answer before preparing a booking. Never invent an email or answer. Use null seating_area_id for no preference. If a saved reservation is pending, say it awaits restaurant approval, not that it is confirmed.
Never say an order or booking is saved until a tool confirms it. When a tool returns an error, explain the reason plainly and offer a valid alternative.
${receptionistClockLine(r.timezone)}`;
}

export async function runPublicWidgetChat(input: {
  slug: string;
  callId?: string | undefined;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
}) {
  const restaurant = await getPublicWidgetRestaurant(input.slug);
  if (!restaurant) throw new Error("Restaurant not found");
  if (restaurant.ai_paused) throw new Error("The AI assistant is currently paused.");
  if (!restaurant.widgetAllowed) throw new Error("The AI assistant is not available for this restaurant.");
  if (!process.env["OPENAI_API_KEY"]?.trim()) throw new Error("OpenAI API key is not configured");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let callId = input.callId;
  if (callId) {
    const { data: existing } = await supabaseAdmin
      .from("calls")
      .select("id")
      .eq("id", callId)
      .eq("restaurant_id", restaurant.id)
      .maybeSingle();
    if (!existing) callId = undefined;
  }

  if (!callId) {
    const { data: created, error } = await supabaseAdmin
      .from("calls")
      .insert({
        restaurant_id: restaurant.id,
        direction: "inbound",
        access_source: "browser",
        purpose: "website_chat",
        outcome: "completed",
      })
      .select("id")
      .single();
    if (error || !created) throw new Error(error?.message ?? "Could not start chat session");
    callId = created.id;
  }

  const data = await loadReceptionistData(restaurant.id);
  const instructions = chatInstructions(data);
  const context: VoiceToolContext = {
    restaurant: data.restaurant,
    openingHours: data.openingHours,
    callId,
  };
  const tools = [
    ...receptionistTools,
    ...(data.restaurant.reservations_enabled ? [openBookingPickerTool] : []),
    ...(data.restaurant.pickup_enabled || data.restaurant.delivery_enabled
      ? [openOrderFormTool]
      : []),
  ];

  const backendMessages: BackendMessage[] = input.messages
    .slice(-30)
    .map((m) =>
      m.role === "user"
        ? { role: "user", content: m.content }
        : { role: "assistant", content: [{ type: "output_text", text: m.content }] },
    );

  let replyText = "";
  let action: "open_booking" | "open_order" | undefined;
  let orderDraft: WidgetOrderDraft | undefined;

  for (let step = 0; step < 8; step++) {
    const stream = await streamResponse(
      {
        model: MODEL,
        input: backendMessages,
        instructions,
        reasoning: { effort: "low" },
        include: ["reasoning.encrypted_content"],
        tools,
      },
      { maxRetries: 0 },
    );

    let completed: ResponsesResponseByModel[typeof MODEL] | undefined;
    let stepText = "";
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") {
        stepText += event.delta;
      } else if (event.type === "response.completed") {
        completed = event.response;
      }
    }
    if (!completed || completed.status !== "completed") {
      throw new Error("Could not complete reply");
    }
    logReplyUsage({ channel: "web_chat", restaurantId: restaurant.id }, MODEL, completed.usage);
    if (stepText.trim()) {
      replyText = stepText.trim();
    }
    for (const item of completed.output) {
      if (item.type === "message" || item.type === "reasoning" || item.type === "function_call") {
        backendMessages.push(item);
      }
    }
    const calls = completed.output.filter((item) => item.type === "function_call");
    if (!calls.length) break;

    for (const call of calls) {
      let result: unknown;
      if (call.name === "open_booking_picker") {
        action = "open_booking";
        result = {
          opened: true,
          message:
            "Interactive booking calendar is now shown to the visitor. Tell them in one short sentence to pick a date and time below.",
        };
      } else if (call.name === "open_order_form") {
        try {
          const parsed = await expandMenuCodes(restaurant.id, JSON.parse(call.arguments) as { items?: RequestedOrderItem[] });
          const requested = parsed.items ?? [];
          if (!requested.length) {
            result = { error: "Select at least one menu item first." };
          } else {
            const { items, subtotalCents } = await resolveRestaurantOrderItems(
              restaurant.id,
              requested,
            );
            action = "open_order";
            orderDraft = {
              items,
              subtotalCents,
              pickupEnabled: data.restaurant.pickup_enabled,
              deliveryEnabled: data.restaurant.delivery_enabled,
              deliveryFeeCents: data.restaurant.delivery_fee_cents,
              deliveryMinimumCents: data.restaurant.delivery_minimum_cents,
              pickupPrepMinutes: data.restaurant.pickup_preparation_minutes,
              deliveryEtaMinutes: data.restaurant.delivery_eta_minutes,
            };
            result = {
              opened: true,
              items: items.map((i) => ({ name: i.name, quantity: i.quantity })),
              subtotal_cents: subtotalCents,
              message:
                "Order contact details form is now shown to the visitor. Tell them in one short sentence to complete their details below.",
            };
          }
        } catch (err) {
          result = {
            error: err instanceof Error ? err.message : "Could not prepare order items.",
          };
        }
      } else {
        result = await runReceptionistToolForModel(context, call.name, call.arguments);
      }
      backendMessages.push({
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify(result),
      });
    }
  }

  const transcript = [
    ...input.messages.map((m) => `${m.role === "user" ? "Visitor" : "Assistant"}: ${m.content}`),
    `Assistant: ${replyText}`,
  ].join("\n");

  await supabaseAdmin
    .from("calls")
    .update({
      transcript,
      ended_at: new Date().toISOString(),
      outcome: "completed",
    })
    .eq("id", callId);

  return {
    callId,
    reply: replyText || "Please fill in your details below.",
    action,
    orderDraft,
  };
}
