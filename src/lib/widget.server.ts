import {
  advanceBookingCutoffMs,
  getClosedDays,
  getOverlapWindowBounds,
  zonedDateTimeToUtc,
} from "./restaurant-rules";
import { resolveVoiceConfig } from "./voice-config";
import { computeAvailableSlots } from "./widget-booking";
import { bookingHoursForDate, validateAdvancedBooking } from "./reservation-rules";
import { issueBookingToken } from "./reservation-management.server";
import { formatChatGreeting } from "./widget-theme";

export async function getPublicWidgetRestaurant(slug: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: restaurant, error } = await supabaseAdmin
    .from("restaurants")
    .select(
      "id, name, slug, phone, pickup_preparation_minutes, delivery_eta_minutes, created_by, ai_paused, receptionist_name, greeting, cuisine_type, suburb, state, timezone, voice, pickup_enabled, delivery_enabled, reservations_enabled, reservation_max_party_size, reservation_advance_days, reservation_slot_minutes, reservation_capacity, reservation_min_party_size, reservation_notice_minutes, reservation_requires_approval, reservation_custom_question, reservation_question_required, reservation_guest_email_required, reservation_self_service_enabled, reservation_seating_enabled, reservation_color",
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

export async function getPublicWidgetAvailability(
  slug: string,
  date: string,
  partySize?: number,
  seatingAreaId?: string,
) {
  const restaurant = await getPublicWidgetRestaurant(slug);
  if (!restaurant) throw new Error("Restaurant not found");
  if (!restaurant.reservations_enabled) {
    return { slots: [], reservationsEnabled: false };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { slots: [], reservationsEnabled: true };
  }

  if (
    partySize !== undefined &&
    (partySize < restaurant.reservation_min_party_size ||
      partySize > restaurant.reservation_max_party_size)
  ) {
    return { slots: [], reservationsEnabled: true };
  }
  const area = seatingAreaId
    ? restaurant.seatingAreas.find((row) => row.id === seatingAreaId)
    : undefined;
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
    const areaSlots = computeAvailableSlots({
      date,
      timezone: restaurant.timezone,
      openingHours: bookingHoursForDate(date, openingHours ?? [], restaurant.specialDates),
      noticeMinutes: restaurant.reservation_notice_minutes,
      slotMinutes: restaurant.reservation_slot_minutes,
      capacity: area.capacity,
      advanceDays: restaurant.reservation_advance_days,
      existingReservations: (reservations ?? []).filter((row) => row.seating_area_id === area.id),
      partySize,
    });
    return {
      slots: slots.flatMap((slot) => {
        const match = areaSlots.find((row) => row.iso === slot.iso);
        return match
          ? [
              {
                ...slot,
                remainingCapacity: Math.min(slot.remainingCapacity, match.remainingCapacity),
              },
            ]
          : [];
      }),
      reservationsEnabled: true,
    };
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
  customerEmail: string;
  customAnswer?: string | undefined;
  seatingAreaId?: string | undefined;
  notes?: string | undefined;
}) {
  const customerEmail = input.customerEmail?.trim() ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    throw new Error("Please enter a valid email address.");
  }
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

  validateAdvancedBooking({
    start: input.reservationStart,
    partySize: input.partySize,
    minPartySize: restaurant.reservation_min_party_size,
    maxPartySize: restaurant.reservation_max_party_size,
    noticeMinutes: restaurant.reservation_notice_minutes,
    timezone: restaurant.timezone,
    openingHours: openingHours ?? [],
    specialDates: restaurant.specialDates,
  });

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
      customer_email: customerEmail,
      custom_answer: input.customAnswer?.trim() ?? "",
      seating_area_id: restaurant.reservation_seating_enabled
        ? (input.seatingAreaId ?? null)
        : null,
      reservation_start: start.toISOString(),
      party_size: input.partySize,
      notes: input.notes?.trim() ?? "",
      source: "ai",
    })
    .select(
      "id, reservation_number, reservation_start, party_size, customer_name, status, seating_area_id",
    )
    .single();

  if (insertErr || !reservation) {
    throw new Error(insertErr?.message ?? "Could not save reservation");
  }

  const managementToken = restaurant.reservation_self_service_enabled
    ? await issueBookingToken(reservation.id, reservation.reservation_start)
    : undefined;
  const seatingAreaName = reservation.seating_area_id
    ? restaurant.seatingAreas.find((a) => a.id === reservation.seating_area_id)?.name
    : undefined;
  const { sendGuestBookingEmail } = await import("@/lib/reservation-guest-email.server");
  await sendGuestBookingEmail({
    reservationId: reservation.id,
    reservationNumber: reservation.reservation_number,
    status: reservation.status,
    reservationStart: reservation.reservation_start,
    partySize: reservation.party_size,
    customerName: reservation.customer_name,
    customerEmail,
    notes: input.notes ?? "",
    seatingArea: seatingAreaName ?? "",
    managementToken,
    restaurant,
  });
  const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
  void emitGhlEvent(restaurant.id, "reservation.created", {
    reservation_id: reservation.id,
    reservation_number: reservation.reservation_number,
    status: reservation.status,
    customer_name: reservation.customer_name,
    customer_phone: input.customerPhone.trim(),
    customer_email: customerEmail,
    reservation_start: reservation.reservation_start,
    party_size: reservation.party_size,
  });
  return { ...reservation, managementToken };
}
