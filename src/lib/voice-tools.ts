import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import {
  advanceBookingCutoffMs,
  getOverlapWindowBounds,
  type OpeningHours,
} from "./restaurant-rules";
import { validateAdvancedBooking } from "./reservation-rules";
import { requireOrderTime } from "./order-timing";
import { isUsablePhoneNumber, resolveCustomerDetails, spokenPhoneNumber } from "./phone-rules";
export { isWithinOpeningHours } from "./restaurant-rules";

type Restaurant = Database["public"]["Tables"]["restaurants"]["Row"];
export type VoiceToolContext = {
  restaurant: Restaurant;
  openingHours: OpeningHours;
  callId: string;
};

const orderItemSchema = z.object({
  menu_item_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(50),
  option_ids: z.array(z.string().uuid()).max(50).default([]),
  notes: z.string().max(500).default(""),
});
export const orderTimestampSchema = z
  .string()
  .trim()
  .refine(
    (v) =>
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/.test(v),
    "Invalid date and time format",
  );

export const prepareOrderSchema = z.object({
  order_type: z.enum(["pickup", "delivery"]),
  customer_name: z.string().trim().min(1).max(120),
  customer_phone: z.string().trim().min(6).max(30),
  requested_at: orderTimestampSchema.nullable().default(null),
  delivery_address: z.string().trim().max(300).default(""),
  delivery_suburb: z.string().trim().max(120).default(""),
  delivery_postcode: z.string().trim().max(4).default(""),
  notes: z.string().trim().max(1000).default(""),
  items: z.array(orderItemSchema).min(1).max(50),
});
export const confirmSchema = z.object({
  operation_id: z.string().uuid(),
  caller_confirmed: z.boolean(),
});
export const prepareReservationSchema = z.object({
  customer_email: z.string().trim().email().max(200).or(z.literal("")).default(""),
  custom_answer: z.string().trim().max(1000).default(""),
  seating_area_id: z.string().uuid().nullable().default(null),
  customer_name: z.string().trim().min(1).max(120),
  customer_phone: z.string().trim().min(6).max(30),
  reservation_start: z.string().datetime({ offset: true }),
  party_size: z.number().int().min(1).max(100),
  notes: z.string().trim().max(1000).default(""),
});
export const callbackSchema = z.object({
  customer_name: z.string().trim().max(120).default(""),
  customer_phone: z.string().trim().min(6).max(30),
  reason: z.string().trim().min(2).max(1000),
});
export const cancelSchema = z.object({ operation_id: z.string().uuid() });

type PreparedOrder = z.infer<typeof prepareOrderSchema> & {
  subtotal_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  resolved_requested_at: string;
  item_snapshots: {
    menu_item_id: string;
    name: string;
    unit_price_cents: number;
    quantity: number;
    options: { id: string; name: string; price_delta_cents: number }[];
    notes: string;
    line_total_cents: number;
  }[];
};

/**
 * Checks the name and number the receptionist passed before anything is prepared or saved. A stand-in name is refused;
 * an incomplete number on a phone call is replaced by the number recorded for that call (the dialling customer's own).
 */
async function withCustomerDetails(context: VoiceToolContext, input: unknown, nameRequired = true): Promise<{ input: unknown; callerNumberNote: string }> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { input, callerNumberNote: "" };
  const raw = input as Record<string, unknown>;
  const name = typeof raw["customer_name"] === "string" ? raw["customer_name"] : "";
  const phone = typeof raw["customer_phone"] === "string" ? raw["customer_phone"] : "";
  let callerNumber: string | null = null;
  if (!isUsablePhoneNumber(phone)) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: call } = await supabaseAdmin.from("calls").select("customer_phone, access_source").eq("id", context.callId).maybeSingle();
    if (call?.access_source === "phone") callerNumber = call.customer_phone;
  }
  const details = resolveCustomerDetails({ name, phone, callerNumber, nameRequired });
  if (!details.ok) throw new Error(details.error);
  return {
    input: { ...raw, customer_name: details.name, customer_phone: details.phone },
    callerNumberNote: details.usedCallerNumber
      ? ` No complete phone number was given, so the number the caller is ringing from (${spokenPhoneNumber(details.phone)}) was used. Tell the caller this number and change it if they want a different one.`
      : "",
  };
}

async function invalidatePrevious(context: VoiceToolContext, type: "order" | "reservation") {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin
    .from("voice_operations")
    .update({ status: "cancelled", error_message: "Replaced by a newer caller request" })
    .eq("call_id", context.callId)
    .eq("operation_type", type)
    .eq("status", "pending");
}

export async function prepareOrder(context: VoiceToolContext, input: unknown) {
  const checked = await withCustomerDetails(context, input);
  const args = prepareOrderSchema.parse(checked.input);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const restaurant = context.restaurant;
  if (restaurant.ai_paused) throw new Error("The receptionist is currently paused");
  if (args.order_type === "pickup" && !restaurant.pickup_enabled)
    throw new Error("Pickup is not currently available");
  if (args.order_type === "delivery" && !restaurant.delivery_enabled)
    throw new Error("Delivery is not currently available");
  if (
    args.order_type === "delivery" &&
    (!args.delivery_address || !/^\d{4}$/.test(args.delivery_postcode))
  )
    throw new Error("A delivery address and four-digit postcode are required");
  if (args.order_type === "delivery") {
    const { data: area, error } = await supabaseAdmin
      .from("delivery_areas")
      .select("postcode")
      .eq("restaurant_id", restaurant.id)
      .eq("postcode", args.delivery_postcode)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!area) throw new Error("That postcode is outside the restaurant’s delivery area");
  }
  const { data: menuItems, error: menuError } = await supabaseAdmin
    .from("menu_items")
    .select("*")
    .eq("restaurant_id", restaurant.id);
  if (menuError) throw new Error(menuError.message);
  const itemIds = args.items.map((item) => item.menu_item_id);
  const { data: groups, error: groupError } = await supabaseAdmin
    .from("menu_option_groups")
    .select("*")
    .in("menu_item_id", itemIds);
  if (groupError) throw new Error(groupError.message);
  const groupIds = groups.map((group) => group.id);
  const { data: options, error: optionError } = groupIds.length
    ? await supabaseAdmin.from("menu_options").select("*").in("option_group_id", groupIds)
    : { data: [], error: null };
  if (optionError) throw new Error(optionError.message);

  const snapshots: PreparedOrder["item_snapshots"] = [];
  for (const requested of args.items) {
    const item = menuItems.find((candidate) => candidate.id === requested.menu_item_id);
    if (!item)
      throw new Error(`No menu item has the ID ${requested.menu_item_id}. Use the exact ID in brackets after the dish name on the menu; do not tell the customer the dish is unavailable.`);
    if (!item.available || item.sold_out)
      throw new Error(`${item.name} is unavailable right now; the rest of the order is fine`);
    const itemGroups = groups.filter((group) => group.menu_item_id === item.id);
    const itemOptions = options.filter((option) =>
      itemGroups.some((group) => group.id === option.option_group_id),
    );
    const chosen = itemOptions.filter((option) => requested.option_ids.includes(option.id));
    if (
      chosen.length !== new Set(requested.option_ids).size ||
      chosen.some((option) => !option.available)
    )
    {
      const unknown = requested.option_ids.filter((id) => !itemOptions.some((option) => option.id === id));
      const off = chosen.filter((option) => !option.available).map((option) => option.name);
      throw new Error(
        unknown.length
          ? `${item.name} has no option with ID ${unknown.join(", ")}. Use only the option IDs listed on that dish's menu line; put any other request in the item notes.`
          : `These choices for ${item.name} are unavailable right now: ${off.join(", ")}`,
      );
    }
    for (const group of itemGroups) {
      const count = chosen.filter((option) => option.option_group_id === group.id).length;
      if (
        count < group.minimum_choices ||
        count > group.maximum_choices ||
        (group.required && count < 1)
      )
        throw new Error(
          `${item.name} needs ${group.minimum_choices === group.maximum_choices ? group.maximum_choices : `${Math.max(group.minimum_choices, group.required ? 1 : 0)} to ${group.maximum_choices}`} "${group.name}" choice(s); ${count} given. Ask the customer which they want.`,
        );
    }
    const unitPrice =
      item.price_cents + chosen.reduce((sum, option) => sum + option.price_delta_cents, 0);
    snapshots.push({
      menu_item_id: item.id,
      name: item.name,
      unit_price_cents: unitPrice,
      quantity: requested.quantity,
      options: chosen.map((option) => ({
        id: option.id,
        name: option.name,
        price_delta_cents: option.price_delta_cents,
      })),
      notes: requested.notes,
      line_total_cents: unitPrice * requested.quantity,
    });
  }
  const subtotal = snapshots.reduce((sum, item) => sum + item.line_total_cents, 0);
  if (args.order_type === "delivery" && subtotal < restaurant.delivery_minimum_cents)
    throw new Error(
      `Delivery requires a minimum subtotal of ${restaurant.delivery_minimum_cents / 100} AUD`,
    );
  const deliveryFee = args.order_type === "delivery" ? restaurant.delivery_fee_cents : 0;
  const resolvedRequestedAt = requireOrderTime(restaurant, context.openingHours, args.order_type, args.requested_at);
  const payload: PreparedOrder = {
    ...args,
    subtotal_cents: subtotal,
    delivery_fee_cents: deliveryFee,
    total_cents: subtotal + deliveryFee,
    resolved_requested_at: resolvedRequestedAt,
    item_snapshots: snapshots,
  };
  await invalidatePrevious(context, "order");
  const { data: operation, error } = await supabaseAdmin
    .from("voice_operations")
    .insert({
      restaurant_id: restaurant.id,
      call_id: context.callId,
      operation_type: "order",
      payload,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return {
    operation_id: operation.id,
    status: "pending",
    subtotal_cents: subtotal,
    delivery_fee_cents: deliveryFee,
    total_cents: payload.total_cents,
    requested_at: resolvedRequestedAt,
    items: snapshots.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      options: item.options.map((option) => option.name),
      line_total_cents: item.line_total_cents,
    })),
    customer_name: payload.customer_name,
    customer_phone: payload.customer_phone,
    message:
      `Order prepared. Read the complete items, choices, customer details, requested time, fees and AUD total back to the caller. Call confirm_order only after they explicitly confirm this exact order.${checked.callerNumberNote}`,
  };
}

export async function confirmOrder(context: VoiceToolContext, input: unknown) {
  const args = confirmSchema.parse(input);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: existing, error: lookupError } = await supabaseAdmin
    .from("voice_operations")
    .select("*")
    .eq("id", args.operation_id)
    .eq("restaurant_id", context.restaurant.id)
    .eq("call_id", context.callId)
    .eq("operation_type", "order")
    .single();
  if (lookupError) throw new Error("Order preparation was not found");
  if (existing.status === "succeeded" && existing.result_id) {
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("id, order_number, total_cents, status")
      .eq("id", existing.result_id)
      .single();
    return {
      operation_id: existing.id,
      status: "succeeded",
      order,
      message: "This order was already saved; do not create a duplicate.",
    };
  }
  if (existing.status !== "pending")
    return {
      operation_id: existing.id,
      status: existing.status,
      message:
        "This prepared order is no longer available for confirmation. Prepare a new order if the caller wants to start again.",
    };
  if (!args.caller_confirmed) {
    await supabaseAdmin
      .from("voice_operations")
      .update({ status: "cancelled", caller_confirmed: false })
      .eq("id", existing.id)
      .eq("status", "pending");
    return {
      operation_id: existing.id,
      status: "cancelled",
      message: "The caller did not confirm. Nothing was saved.",
    };
  }
  // Recheck before claiming the proposal: hours may have changed since preparation.
  const timing = z.object({ order_type: z.enum(["pickup", "delivery"]), resolved_requested_at: z.string().datetime() }).parse(existing.payload);
  const [{ data: currentRestaurant, error: restaurantError }, { data: currentHours, error: hoursError }] = await Promise.all([
    supabaseAdmin.from("restaurants").select("timezone, pickup_notice_minutes, pickup_preparation_minutes, delivery_eta_minutes").eq("id", context.restaurant.id).single(),
    supabaseAdmin.from("opening_hours").select("*").eq("restaurant_id", context.restaurant.id),
  ]);
  if (restaurantError || hoursError) throw new Error("Could not verify the restaurant’s current opening hours. Please try again.");
  requireOrderTime(currentRestaurant, currentHours, timing.order_type, timing.resolved_requested_at);
  const { data: claimed, error: claimError } = await supabaseAdmin
    .from("voice_operations")
    .update({ status: "unknown", caller_confirmed: true })
    .eq("id", existing.id)
    .eq("status", "pending")
    .select("id")
    .single();
  if (claimError || !claimed)
    throw new Error(
      "This order changed before confirmation; ask the caller to confirm the latest version",
    );
  const payload = prepareOrderSchema
    .extend({
      subtotal_cents: z.number().int(),
      delivery_fee_cents: z.number().int(),
      total_cents: z.number().int(),
      resolved_requested_at: z.string().datetime(),
      item_snapshots: z.array(
        z.object({
          menu_item_id: z.string().uuid(),
          name: z.string(),
          unit_price_cents: z.number().int(),
          quantity: z.number().int(),
          options: z.array(
            z.object({
              id: z.string().uuid(),
              name: z.string(),
              price_delta_cents: z.number().int(),
            }),
          ),
          notes: z.string(),
          line_total_cents: z.number().int(),
        }),
      ),
    })
    .parse(existing.payload);
  const { data: call, error: callLookupError } = await supabaseAdmin
    .from("calls")
    .select("direction")
    .eq("id", context.callId)
    .single();
  if (callLookupError) throw new Error(callLookupError.message);
  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .insert({
      restaurant_id: context.restaurant.id,
      call_id: context.callId,
      order_type: payload.order_type,
      customer_name: payload.customer_name,
      customer_phone: payload.customer_phone,
      requested_at: payload.resolved_requested_at,
      delivery_address: payload.order_type === "delivery" ? payload.delivery_address : null,
      delivery_suburb: payload.order_type === "delivery" ? payload.delivery_suburb : null,
      delivery_postcode: payload.order_type === "delivery" ? payload.delivery_postcode : null,
      notes: payload.notes,
      subtotal_cents: payload.subtotal_cents,
      delivery_fee_cents: payload.delivery_fee_cents,
      total_cents: payload.total_cents,
      source: call.direction === "test" ? "test" : "ai",
    })
    .select("*")
    .single();
  if (orderError) {
    await supabaseAdmin
      .from("voice_operations")
      .update({ status: "failed", error_message: orderError.message })
      .eq("id", existing.id);
    throw new Error(orderError.message);
  }
  const { error: itemsError } = await supabaseAdmin.from("order_items").insert(
    payload.item_snapshots.map((item) => ({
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
  if (itemsError) {
    await supabaseAdmin.from("orders").delete().eq("id", order.id);
    await supabaseAdmin
      .from("voice_operations")
      .update({ status: "failed", error_message: itemsError.message })
      .eq("id", existing.id);
    throw new Error(itemsError.message);
  }
  await supabaseAdmin
    .from("voice_operations")
    .update({ status: "succeeded", result_id: order.id })
    .eq("id", existing.id);
  if (order.source !== "test") {
    const { sendOrderConfirmationText } = await import("@/lib/order-text.server");
    await sendOrderConfirmationText(order.id);
    const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
    void emitGhlEvent(context.restaurant.id, "order.created", {
      order_id: order.id,
      order_number: order.order_number,
      order_type: order.order_type,
      status: order.status,
      customer_name: order.customer_name,
      customer_phone: order.customer_phone,
      total_cents: order.total_cents,
      requested_at: order.requested_at,
      items: payload.item_snapshots,
    });
  }
  return {
    operation_id: existing.id,
    status: "succeeded",
    order_id: order.id,
    order_number: order.order_number,
    total_cents: order.total_cents,
    message: `Order ${order.order_number} is saved and visible on the restaurant’s live orders screen.`,
  };
}

export async function prepareReservation(context: VoiceToolContext, input: unknown) {
  const checked = await withCustomerDetails(context, input);
  const parsed = prepareReservationSchema.parse(checked.input);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const restaurant = context.restaurant;
  // Seating areas switched off: the booking is taken with no area, against overall capacity only.
  const args = restaurant.reservation_seating_enabled ? parsed : { ...parsed, seating_area_id: null };
  if (!restaurant.reservations_enabled || restaurant.ai_paused)
    throw new Error("Reservations are not currently available");
  const start = new Date(args.reservation_start);
  if (start.getTime() <= Date.now()) throw new Error("Choose a future reservation time");
  if (
    start.getTime() >
    advanceBookingCutoffMs(restaurant.timezone, restaurant.reservation_advance_days)
  )
    throw new Error(`Bookings open ${restaurant.reservation_advance_days} days ahead`);
  if (args.party_size > restaurant.reservation_max_party_size)
    throw new Error(
      `Phone bookings are limited to ${restaurant.reservation_max_party_size} guests`,
    );
  const { data: specialDates, error: datesError } = await supabaseAdmin.from("reservation_special_dates").select("*").eq("restaurant_id", restaurant.id);
  if (datesError) throw new Error(datesError.message);
  validateAdvancedBooking({ start: args.reservation_start, partySize: args.party_size,
    minPartySize: restaurant.reservation_min_party_size, maxPartySize: restaurant.reservation_max_party_size,
    noticeMinutes: restaurant.reservation_notice_minutes, timezone: restaurant.timezone,
    openingHours: context.openingHours, specialDates });
  if (restaurant.reservation_guest_email_required && !args.customer_email) throw new Error("A guest email address is required");
  if (restaurant.reservation_question_required && !args.custom_answer) throw new Error(`Please answer: ${restaurant.reservation_custom_question}`);
  if (args.seating_area_id) {
    const { data: area, error: areaError } = await supabaseAdmin.from("seating_areas").select("capacity").eq("restaurant_id", restaurant.id).eq("id", args.seating_area_id).eq("active", true).maybeSingle();
    if (areaError) throw new Error(areaError.message);
    if (!area) throw new Error("That seating area is unavailable");
    const { windowStart, slotEnd } = getOverlapWindowBounds(args.reservation_start, restaurant.reservation_slot_minutes);
    const { data: seated, error: seatedError } = await supabaseAdmin.from("reservations").select("party_size").eq("restaurant_id", restaurant.id).eq("seating_area_id", args.seating_area_id).in("status", ["pending", "confirmed", "arrived"]).gt("reservation_start", windowStart).lt("reservation_start", slotEnd);
    if (seatedError) throw new Error(seatedError.message);
    if (seated.reduce((total, row) => total + row.party_size, 0) + args.party_size > area.capacity) throw new Error("That seating area does not have enough capacity");
  }
  await checkCapacity(context, args.reservation_start, args.party_size);
  await invalidatePrevious(context, "reservation");
  const { data: operation, error } = await supabaseAdmin
    .from("voice_operations")
    .insert({
      restaurant_id: restaurant.id,
      call_id: context.callId,
      operation_type: "reservation",
      payload: args,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return {
    operation_id: operation.id,
    status: "pending",
    ...args,
    message:
      `Reservation prepared. Read back the date, local time, party size, name and phone. Call confirm_reservation only after the caller explicitly confirms this exact booking.${checked.callerNumberNote}`,
  };
}

async function checkCapacity(context: VoiceToolContext, start: string, partySize: number) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { windowStart, slotEnd } = getOverlapWindowBounds(
    start,
    context.restaurant.reservation_slot_minutes,
  );
  const { data: existing, error } = await supabaseAdmin
    .from("reservations")
    .select("party_size")
    .eq("restaurant_id", context.restaurant.id)
    .in("status", ["pending", "confirmed", "arrived"])
    .gt("reservation_start", windowStart)
    .lt("reservation_start", slotEnd);
  if (error) throw new Error(error.message);
  if (
    existing.reduce((sum, reservation) => sum + reservation.party_size, 0) + partySize >
    context.restaurant.reservation_capacity
  )
    throw new Error("That time slot does not have enough remaining capacity");
}

export async function confirmReservation(context: VoiceToolContext, input: unknown) {
  const args = confirmSchema.parse(input);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: existing, error } = await supabaseAdmin
    .from("voice_operations")
    .select("*")
    .eq("id", args.operation_id)
    .eq("restaurant_id", context.restaurant.id)
    .eq("call_id", context.callId)
    .eq("operation_type", "reservation")
    .single();
  if (error) throw new Error("Reservation preparation was not found");
  if (existing.status === "succeeded" && existing.result_id) {
    const { data: reservation } = await supabaseAdmin
      .from("reservations")
      .select("id, reservation_number, status")
      .eq("id", existing.result_id)
      .single();
    return {
      operation_id: existing.id,
      status: "succeeded",
      reservation,
      message: "This reservation was already saved; do not create a duplicate.",
    };
  }
  if (existing.status !== "pending")
    return {
      operation_id: existing.id,
      status: existing.status,
      message: "This prepared reservation is no longer available. Prepare a new one if needed.",
    };
  if (!args.caller_confirmed) {
    await supabaseAdmin
      .from("voice_operations")
      .update({ status: "cancelled" })
      .eq("id", existing.id)
      .eq("status", "pending");
    return {
      operation_id: existing.id,
      status: "cancelled",
      message: "The caller did not confirm. Nothing was booked.",
    };
  }
  const { data: claimed, error: claimError } = await supabaseAdmin
    .from("voice_operations")
    .update({ status: "unknown", caller_confirmed: true })
    .eq("id", existing.id)
    .eq("status", "pending")
    .select("id")
    .single();
  if (claimError || !claimed)
    throw new Error("This reservation changed before confirmation; confirm the latest version");
  try {
    const payload = prepareReservationSchema.parse(existing.payload);
    await checkCapacity(context, payload.reservation_start, payload.party_size);
    const { data: call, error: callLookupError } = await supabaseAdmin
      .from("calls")
      .select("direction")
      .eq("id", context.callId)
      .single();
    if (callLookupError) throw new Error(callLookupError.message);
    const { data: reservation, error: reservationError } = await supabaseAdmin
      .from("reservations")
      .insert({
        restaurant_id: context.restaurant.id,
        call_id: context.callId,
        customer_name: payload.customer_name,
        customer_phone: payload.customer_phone,
        customer_email: payload.customer_email,
        custom_answer: payload.custom_answer,
        seating_area_id: payload.seating_area_id,
        reservation_start: payload.reservation_start,
        party_size: payload.party_size,
        notes: payload.notes,
        source: call.direction === "test" ? "test" : "ai",
      })
      .select("*")
      .single();
    if (reservationError) throw new Error(reservationError.message);
    await supabaseAdmin
      .from("voice_operations")
      .update({ status: "succeeded", result_id: reservation.id })
      .eq("id", existing.id);
    if (reservation.source !== "test") {
      const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
      void emitGhlEvent(context.restaurant.id, "reservation.created", {
        reservation_id: reservation.id,
        reservation_number: reservation.reservation_number,
        status: reservation.status,
        customer_name: reservation.customer_name,
        customer_phone: reservation.customer_phone,
        customer_email: reservation.customer_email,
        reservation_start: reservation.reservation_start,
        party_size: reservation.party_size,
      });
    }
    return {
      operation_id: existing.id,
      status: "succeeded",
      reservation_id: reservation.id,
      reservation_number: reservation.reservation_number,
      message: reservation.status === "pending" ? `Reservation request ${reservation.reservation_number} is saved and awaiting restaurant approval. Do not say it is confirmed.` : `Reservation ${reservation.reservation_number} is confirmed and visible to restaurant staff.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not save reservation";
    await supabaseAdmin
      .from("voice_operations")
      .update({ status: "failed", error_message: msg })
      .eq("id", existing.id);
    throw err;
  }
}

export async function requestCallback(context: VoiceToolContext, input: unknown) {
  // A callback may be saved without a name, but never with a stand-in one or an incomplete number.
  const checked = await withCustomerDetails(context, input, false);
  const args = callbackSchema.parse(checked.input);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: callback, error } = await supabaseAdmin
    .from("callback_requests")
    .insert({
      restaurant_id: context.restaurant.id,
      call_id: context.callId,
      customer_name: args.customer_name,
      customer_phone: args.customer_phone,
      reason: args.reason,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return {
    operation_id: callback.id,
    status: "succeeded",
    message: `A staff callback request has been saved. Do not promise a specific callback time.${checked.callerNumberNote}`,
  };
}

export async function cancelPreparedAction(context: VoiceToolContext, input: unknown) {
  const args = cancelSchema.parse(input);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: operation, error } = await supabaseAdmin
    .from("voice_operations")
    .update({
      status: "cancelled",
      error_message: "Cancelled or corrected by the caller before execution",
    })
    .eq("id", args.operation_id)
    .eq("restaurant_id", context.restaurant.id)
    .eq("call_id", context.callId)
    .eq("status", "pending")
    .select("id, status")
    .single();
  if (error)
    return {
      operation_id: args.operation_id,
      status: "unchanged",
      message:
        "The action was already completed or is no longer pending. Do not claim it was cancelled.",
    };
  return {
    operation_id: operation.id,
    status: "cancelled",
    message: "The prepared action was cancelled before anything was saved.",
  };
}
