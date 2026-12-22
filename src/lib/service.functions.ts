import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { advanceBookingCutoffMs, getOverlapWindowBounds } from "@/lib/restaurant-rules";
import { staffStatusSources, validateAdvancedBooking } from "@/lib/reservation-rules";
import { confirmOrder, prepareOrder } from "@/lib/voice-tools";
import { orderSourceLabel } from "@/lib/order-source";

const restaurantInput = z.object({ restaurantId: z.string().uuid() });
const orderStatuses = ["new", "accepted", "preparing", "ready", "completed", "cancelled"] as const;

export const getOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const { data: orders, error } = await context.supabase
      .from("orders")
      .select(
        "*, items:order_items(*), call:calls!orders_call_id_fkey(id, direction, access_source, purpose, summary, transcript, usage_seconds, started_at, call_recordings(id, status, duration_seconds, expires_at))",
      )
      .eq("restaurant_id", data.restaurantId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return orders.map(({ call, ...order }) => ({
      ...order,
      sourceLabel: orderSourceLabel(order.source, call),
      call: call
        ? {
            id: call.id,
            purpose: call.purpose,
            access_source: call.access_source,
            summary: call.summary,
            transcript: call.transcript,
            usage_seconds: call.usage_seconds,
            started_at: call.started_at,
            recordings: call.call_recordings ?? [],
          }
        : null,
    }));
  });

export const updateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      orderId: z.string().uuid(),
      restaurantId: z.string().uuid(),
      status: z.enum(orderStatuses),
      note: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { data: order, error } = await context.supabase
      .from("orders")
      .update({ status: data.status })
      .eq("id", data.orderId)
      .eq("restaurant_id", data.restaurantId)
      .select("*, items:order_items(*)")
      .single();
    if (error) throw new Error(error.message);
    const { error: eventError } = await context.supabase.from("order_events").insert({
      order_id: data.orderId,
      actor_id: context.userId,
      status: data.status,
      note: data.note ?? "",
    });
    if (eventError) throw new Error(eventError.message);
    if (order.source !== "test") {
      const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
      await emitGhlEvent(data.restaurantId, "order.status_changed", {
        order_id: order.id,
        order_number: order.order_number,
        status: order.status,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        total_cents: order.total_cents,
        note: data.note ?? "",
      });
    }
    return order;
  });

export const copyOrderPaymentLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      orderId: z.string().uuid(),
      restaurantId: z.string().uuid(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { readAdminLevel } = await import("@/lib/admin-audit.server");
    const isAdmin = Boolean(await readAdminLevel(context.userId));
    if (!isAdmin) {
      const { data: isMember, error } = await context.supabase.rpc("has_restaurant_role", {
        _restaurant_id: data.restaurantId,
        _roles: ["owner", "staff"],
      });
      if (error || isMember !== true) {
        throw new Error("You do not have access to this restaurant.");
      }
    }
    const { getOrderPaymentLinkForStaff } = await import("@/lib/order-payments.server");
    return getOrderPaymentLinkForStaff(data.orderId, data.restaurantId);
  });

export const getReservations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const { data: reservations, error } = await context.supabase
      .from("reservations")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .gte("reservation_start", cutoff)
      .order("reservation_start", { ascending: true })
      .limit(500);
    if (error) throw new Error(error.message);
    return reservations;
  });

export const createReservation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      customerName: z.string().trim().min(1).max(120),
      customerPhone: z.string().trim().min(6).max(30),
      customerEmail: z.string().trim().email("Please enter a valid email address.").max(200),
      customAnswer: z.string().trim().max(1000).default(""),
      seatingAreaId: z.string().uuid().nullable().default(null),
      reservationStart: z.string().datetime(),
      partySize: z.number().int().min(1).max(100),
      notes: z.string().trim().max(1000),
      source: z.enum(["manual", "test"]).default("manual"),
    }),
  )
  .handler(async ({ data, context }) => {
    const { data: restaurant, error: restaurantError } = await context.supabase
      .from("restaurants")
      .select("*")
      .eq("id", data.restaurantId)
      .single();
    if (restaurantError) throw new Error(restaurantError.message);
    const { checkServiceAccess } = await import("@/lib/subscriptions.server");
    if (!(await checkServiceAccess(restaurant.id, "reservations")).allowed) {
      throw new Error("Not available in your plan. Please contact us to upgrade.");
    }
    if (!restaurant.reservations_enabled || (data.source !== "manual" && restaurant.ai_paused)) {
      throw new Error("Reservations are not currently enabled");
    }
    const start = new Date(data.reservationStart);
    const now = Date.now();
    if (start.getTime() <= now) throw new Error("Choose a future reservation time");
    if (
      start.getTime() >
      advanceBookingCutoffMs(restaurant.timezone, restaurant.reservation_advance_days, now)
    )
      throw new Error(`Bookings open ${restaurant.reservation_advance_days} days ahead`);
    if (data.partySize > restaurant.reservation_max_party_size)
      throw new Error(`Bookings are limited to ${restaurant.reservation_max_party_size} guests`);
    const { data: openingHours, error: hoursError } = await context.supabase
      .from("opening_hours")
      .select("*")
      .eq("restaurant_id", data.restaurantId);
    if (hoursError) throw new Error(hoursError.message);
    const { data: specialDates, error: datesError } = await context.supabase
      .from("reservation_special_dates")
      .select("*")
      .eq("restaurant_id", data.restaurantId);
    if (datesError) throw new Error(datesError.message);
    validateAdvancedBooking({
      start: data.reservationStart,
      partySize: data.partySize,
      minPartySize: restaurant.reservation_min_party_size,
      maxPartySize: restaurant.reservation_max_party_size,
      noticeMinutes: restaurant.reservation_notice_minutes,
      timezone: restaurant.timezone,
      openingHours,
      specialDates,
    });
    const { windowStart, slotEnd } = getOverlapWindowBounds(
      data.reservationStart,
      restaurant.reservation_slot_minutes,
    );
    const { data: existing, error: existingError } = await context.supabase
      .from("reservations")
      .select("party_size")
      .eq("restaurant_id", data.restaurantId)
      .in("status", ["pending", "confirmed", "arrived"])
      .gt("reservation_start", windowStart)
      .lt("reservation_start", slotEnd);
    if (existingError) throw new Error(existingError.message);
    const booked = existing.reduce((total, reservation) => total + reservation.party_size, 0);
    if (booked + data.partySize > restaurant.reservation_capacity)
      throw new Error("That time slot does not have enough capacity");
    const { data: reservation, error } = await context.supabase
      .from("reservations")
      .insert({
        restaurant_id: data.restaurantId,
        customer_name: data.customerName,
        customer_phone: data.customerPhone,
        customer_email: data.customerEmail,
        custom_answer: data.customAnswer,
        seating_area_id: restaurant.reservation_seating_enabled ? data.seatingAreaId : null,
        reservation_start: data.reservationStart,
        party_size: data.partySize,
        notes: data.notes,
        source: data.source,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (reservation.source !== "test") {
      if (reservation.customer_email.trim()) {
        const { issueBookingToken } = await import("@/lib/reservation-management.server");
        const { sendGuestBookingEmail } = await import("@/lib/reservation-guest-email.server");
        const managementToken = restaurant.reservation_self_service_enabled
          ? await issueBookingToken(reservation.id, reservation.reservation_start)
          : undefined;
        await sendGuestBookingEmail({
          reservationId: reservation.id,
          reservationNumber: reservation.reservation_number,
          status: reservation.status,
          reservationStart: reservation.reservation_start,
          partySize: reservation.party_size,
          customerName: reservation.customer_name,
          customerEmail: reservation.customer_email,
          notes: reservation.notes,
          managementToken,
          source: reservation.source,
          restaurant,
        });
      }
      const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
      await emitGhlEvent(data.restaurantId, "reservation.created", {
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
    return reservation;
  });

export const createTestOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      menuItemId: z.string().uuid(),
      optionIds: z.array(z.string().uuid()).default([]),
      quantity: z.number().int().min(1).max(20),
      orderType: z.enum(["pickup", "delivery"]),
      customerName: z.string().trim().min(1).max(100),
      customerPhone: z.string().trim().min(8).max(30),
      notes: z.string().max(300).nullable(),
      addressLine1: z.string().max(200).optional(),
      suburb: z.string().max(100).optional(),
      postcode: z.string().max(10).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { data: restaurant, error } = await context.supabase
      .from("restaurants")
      .select("*")
      .eq("id", data.restaurantId)
      .single();
    if (error || !restaurant) throw new Error("Restaurant not found or access denied");
    if (!restaurant.pickup_enabled && data.orderType === "pickup")
      throw new Error("Pickup is disabled");
    if (!restaurant.delivery_enabled && data.orderType === "delivery")
      throw new Error("Delivery is disabled");
    const { data: call, error: callError } = await context.supabase
      .from("calls")
      .insert({
        restaurant_id: restaurant.id,
        direction: "test",
        outcome: "in_progress",
        access_source: "browser",
        started_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (callError || !call) throw new Error(callError?.message ?? "Could not create test call");
    const { data: openingHours, error: hoursError } = await context.supabase
      .from("opening_hours")
      .select("*")
      .eq("restaurant_id", restaurant.id);
    if (hoursError) throw new Error(hoursError.message);
    try {
      const toolContext = { restaurant, openingHours, callId: call.id };
      const prepared = await prepareOrder(toolContext, {
        order_type: data.orderType,
        customer_name: data.customerName,
        customer_phone: data.customerPhone,
        notes: data.notes ?? "",
        requested_at: null,
        delivery_address: data.addressLine1 ?? "",
        delivery_suburb: data.suburb ?? "",
        delivery_postcode: data.postcode ?? "",
        items: [
          {
            menu_item_id: data.menuItemId,
            option_ids: data.optionIds,
            quantity: data.quantity,
            notes: "",
          },
        ],
      });
      const result = await confirmOrder(toolContext, {
        operation_id: prepared.operation_id,
        caller_confirmed: true,
      });
      await context.supabase
        .from("calls")
        .update({ outcome: "completed", ended_at: new Date().toISOString() })
        .eq("id", call.id);
      return result;
    } catch (caught) {
      await context.supabase
        .from("calls")
        .update({ outcome: "failed", ended_at: new Date().toISOString() })
        .eq("id", call.id);
      throw caught;
    }
  });

export const updateReservationDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      reservationId: z.string().uuid(),
      restaurantId: z.string().uuid(),
      customerName: z.string().trim().min(1).max(100),
      customerPhone: z.string().trim().min(8).max(30),
      customerEmail: z.string().trim().email("Please enter a valid email address.").max(200),
      customAnswer: z.string().trim().max(1000).default(""),
      seatingAreaId: z.string().uuid().nullable().default(null),
      reservationStart: z.string().datetime(),
      partySize: z.number().int().min(1).max(40),
      notes: z.string().max(400),
    }),
  )
  .handler(async ({ data, context }) => {
    const [{ data: existingRow, error: rowError }, { data: restaurant, error: restError }] =
      await Promise.all([
        context.supabase
          .from("reservations")
          .select("*")
          .eq("id", data.reservationId)
          .eq("restaurant_id", data.restaurantId)
          .maybeSingle(),
        context.supabase.from("restaurants").select("*").eq("id", data.restaurantId).single(),
      ]);
    if (rowError || !existingRow) throw new Error("Reservation not found or access denied");
    if (restError || !restaurant) throw new Error("Restaurant not found or access denied");

    const nextSeatingAreaId = restaurant.reservation_seating_enabled ? data.seatingAreaId : null;
    const timeChanged =
      new Date(existingRow.reservation_start).getTime() !==
      new Date(data.reservationStart).getTime();
    const partyChanged = existingRow.party_size !== data.partySize;
    const seatingChanged = (existingRow.seating_area_id ?? null) !== nextSeatingAreaId;

    if (timeChanged || partyChanged || seatingChanged) {
      const start = new Date(data.reservationStart);
      const now = Date.now();
      if (timeChanged && start.getTime() <= now) {
        throw new Error("Choose a future reservation time");
      }
      if (
        timeChanged &&
        start.getTime() >
          advanceBookingCutoffMs(restaurant.timezone, restaurant.reservation_advance_days, now)
      ) {
        throw new Error(`Bookings open ${restaurant.reservation_advance_days} days ahead`);
      }
      if (data.partySize > restaurant.reservation_max_party_size) {
        throw new Error(`Bookings are limited to ${restaurant.reservation_max_party_size} guests`);
      }
      const [{ data: openingHours, error: hoursError }, { data: specialDates, error: datesError }] =
        await Promise.all([
          context.supabase.from("opening_hours").select("*").eq("restaurant_id", data.restaurantId),
          context.supabase
            .from("reservation_special_dates")
            .select("*")
            .eq("restaurant_id", data.restaurantId),
        ]);
      if (hoursError) throw new Error(hoursError.message);
      if (datesError) throw new Error(datesError.message);

      validateAdvancedBooking({
        start: data.reservationStart,
        partySize: data.partySize,
        minPartySize: restaurant.reservation_min_party_size,
        maxPartySize: restaurant.reservation_max_party_size,
        noticeMinutes: timeChanged ? restaurant.reservation_notice_minutes : 0,
        timezone: restaurant.timezone,
        openingHours,
        specialDates,
        ...(timeChanged ? {} : { nowMs: Math.min(now, start.getTime() - 60_000) }),
      });

      const { windowStart, slotEnd } = getOverlapWindowBounds(
        data.reservationStart,
        restaurant.reservation_slot_minutes,
      );
      const { data: overlapping, error: overlapError } = await context.supabase
        .from("reservations")
        .select("party_size, seating_area_id")
        .eq("restaurant_id", data.restaurantId)
        .neq("id", data.reservationId)
        .in("status", ["pending", "confirmed", "arrived"])
        .gt("reservation_start", windowStart)
        .lt("reservation_start", slotEnd);
      if (overlapError) throw new Error(overlapError.message);
      const booked = overlapping.reduce((total, item) => total + item.party_size, 0);
      if (booked + data.partySize > restaurant.reservation_capacity) {
        throw new Error("That time slot does not have enough capacity");
      }

      if (nextSeatingAreaId) {
        const { data: area } = await context.supabase
          .from("seating_areas")
          .select("id, capacity, active")
          .eq("id", nextSeatingAreaId)
          .eq("restaurant_id", data.restaurantId)
          .maybeSingle();
        if (!area || !area.active) {
          throw new Error("That seating area is unavailable");
        }
        const areaBooked = overlapping
          .filter((item) => item.seating_area_id === area.id)
          .reduce((total, item) => total + item.party_size, 0);
        if (areaBooked + data.partySize > area.capacity) {
          throw new Error("That seating area does not have enough capacity");
        }
      }
    }

    const { data: updated, error: updateError } = await context.supabase
      .from("reservations")
      .update({
        customer_name: data.customerName,
        customer_phone: data.customerPhone,
        customer_email: data.customerEmail,
        custom_answer: data.customAnswer,
        seating_area_id: nextSeatingAreaId,
        reservation_start: data.reservationStart,
        party_size: data.partySize,
        notes: data.notes,
      })
      .eq("id", data.reservationId)
      .eq("restaurant_id", data.restaurantId)
      .select("*")
      .single();
    if (updateError) throw new Error(updateError.message);
    if ((timeChanged || partyChanged) && updated.customer_email.trim()) {
      const { issueBookingToken } = await import("@/lib/reservation-management.server");
      const { sendGuestBookingEmail } = await import("@/lib/reservation-guest-email.server");
      const managementToken =
        restaurant.reservation_self_service_enabled &&
        ["pending", "confirmed"].includes(updated.status)
          ? await issueBookingToken(updated.id, updated.reservation_start)
          : undefined;
      await sendGuestBookingEmail({
        reservationId: updated.id,
        reservationNumber: updated.reservation_number,
        status: "rescheduled",
        reservationStart: updated.reservation_start,
        partySize: updated.party_size,
        customerName: updated.customer_name,
        customerEmail: updated.customer_email,
        notes: updated.notes,
        managementToken,
        source: updated.source,
        restaurant,
      });
    }
    return updated;
  });

export const updateReservationStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      reservationId: z.string().uuid(),
      restaurantId: z.string().uuid(),
      status: z.enum(["rejected", "confirmed", "arrived", "completed", "cancelled"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const { data: reservation, error } = await context.supabase
      .from("reservations")
      .update({ status: data.status })
      .eq("id", data.reservationId)
      .eq("restaurant_id", data.restaurantId)
      .in("status", [...staffStatusSources(data.status)] as ("pending" | "confirmed" | "arrived")[])
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!reservation)
      throw new Error("This booking has already changed. Check its latest status and try again.");
    if (reservation.source !== "test") {
      if (
        ["confirmed", "rejected", "cancelled"].includes(reservation.status) &&
        reservation.customer_email.trim()
      ) {
        const { data: rest } = await context.supabase
          .from("restaurants")
          .select(
            "name, phone, timezone, address_line1, suburb, state, reservation_self_service_enabled",
          )
          .eq("id", data.restaurantId)
          .maybeSingle();
        if (rest) {
          const { issueBookingToken } = await import("@/lib/reservation-management.server");
          const { sendGuestBookingEmail } = await import("@/lib/reservation-guest-email.server");
          const managementToken =
            rest.reservation_self_service_enabled && reservation.status === "confirmed"
              ? await issueBookingToken(reservation.id, reservation.reservation_start)
              : undefined;
          await sendGuestBookingEmail({
            reservationId: reservation.id,
            reservationNumber: reservation.reservation_number,
            status: reservation.status,
            reservationStart: reservation.reservation_start,
            partySize: reservation.party_size,
            customerName: reservation.customer_name,
            customerEmail: reservation.customer_email,
            notes: reservation.notes,
            managementToken,
            source: reservation.source,
            restaurant: rest,
          });
        }
      }
      const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
      await emitGhlEvent(data.restaurantId, "reservation.status_changed", {
        reservation_id: reservation.id,
        reservation_number: reservation.reservation_number,
        status: reservation.status,
        customer_name: reservation.customer_name,
        customer_phone: reservation.customer_phone,
        reservation_start: reservation.reservation_start,
        party_size: reservation.party_size,
      });
    }
    return reservation;
  });

export const getCalls = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const { data: calls, error } = await context.supabase
      .from("calls")
      .select(
        "*, call_recordings(id, status, duration_seconds, expires_at), orders:orders!orders_call_id_fkey(id, order_number)",
      )
      .eq("restaurant_id", data.restaurantId)
      .order("started_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return calls;
  });
