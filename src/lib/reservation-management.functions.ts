import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { BOOKING_TOKEN_PATTERN } from "./reservation-rules";

const tokenSchema = z.string().regex(BOOKING_TOKEN_PATTERN);
export const getManagedBooking = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: tokenSchema }))
  .handler(async ({ data }) => {
    const { loadManagedBooking } = await import("./reservation-management.server");
    const { booking, restaurant, canChange } = await loadManagedBooking(data.token);
    return {
      number: booking.reservation_number,
      start: booking.reservation_start,
      partySize: booking.party_size,
      status: booking.status,
      restaurantName: restaurant.name,
      slug: restaurant.slug,
      timezone: restaurant.timezone,
      canChange,
    };
  });

export const changeManagedBooking = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      token: tokenSchema,
      action: z.enum(["cancel", "reschedule"]),
      start: z.string().datetime().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { loadManagedBooking, hashBookingToken } =
      await import("./reservation-management.server");
    const { booking, restaurant, canChange } = await loadManagedBooking(data.token);
    if (!canChange)
      throw new Error("Online changes are closed for this booking. Please contact the restaurant.");
    if (data.action === "reschedule" && !data.start) throw new Error("Choose a new date and time.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (data.action === "reschedule") {
      const nextStart = data.start!;
      const [
        { data: fullRest, error: restErr },
        { data: openingHours, error: hrsErr },
        { data: specialDates, error: datesErr },
      ] = await Promise.all([
        supabaseAdmin
          .from("restaurants")
          .select(
            "id, timezone, reservation_min_party_size, reservation_max_party_size, reservation_notice_minutes, reservation_advance_days, reservation_slot_minutes, reservation_capacity",
          )
          .eq("id", booking.restaurant_id)
          .single(),
        supabaseAdmin.from("opening_hours").select("*").eq("restaurant_id", booking.restaurant_id),
        supabaseAdmin
          .from("reservation_special_dates")
          .select("*")
          .eq("restaurant_id", booking.restaurant_id),
      ]);
      if (restErr || !fullRest) throw new Error("Restaurant not found.");
      if (hrsErr) throw new Error(hrsErr.message);
      if (datesErr) throw new Error(datesErr.message);

      const { advanceBookingCutoffMs, getOverlapWindowBounds } = await import("./restaurant-rules");
      const { validateAdvancedBooking } = await import("./reservation-rules");

      if (
        new Date(nextStart).getTime() >
        advanceBookingCutoffMs(fullRest.timezone, fullRest.reservation_advance_days)
      ) {
        throw new Error(`Bookings open up to ${fullRest.reservation_advance_days} days ahead.`);
      }

      validateAdvancedBooking({
        start: nextStart,
        partySize: booking.party_size,
        minPartySize: fullRest.reservation_min_party_size,
        maxPartySize: fullRest.reservation_max_party_size,
        noticeMinutes: fullRest.reservation_notice_minutes,
        timezone: fullRest.timezone,
        openingHours: openingHours ?? [],
        specialDates: specialDates ?? [],
      });

      const { windowStart, slotEnd } = getOverlapWindowBounds(
        nextStart,
        fullRest.reservation_slot_minutes,
      );
      const { data: overlapping, error: capErr } = await supabaseAdmin
        .from("reservations")
        .select("party_size")
        .eq("restaurant_id", booking.restaurant_id)
        .neq("id", booking.id)
        .in("status", ["pending", "confirmed", "arrived"])
        .gt("reservation_start", windowStart)
        .lt("reservation_start", slotEnd);
      if (capErr) throw new Error(capErr.message);
      const booked = (overlapping ?? []).reduce((sum, item) => sum + item.party_size, 0);
      if (booked + booking.party_size > fullRest.reservation_capacity) {
        throw new Error("That time slot does not have enough capacity.");
      }
    }

    const patch =
      data.action === "cancel"
        ? { status: "cancelled" as const }
        : {
            reservation_start: data.start ?? booking.reservation_start,
            status: restaurant.reservation_requires_approval
              ? ("pending" as const)
              : ("confirmed" as const),
            management_token_expires_at: new Date(
              new Date(data.start ?? booking.reservation_start).getTime() + 86_400_000,
            ).toISOString(),
          };
    const { data: updated, error } = await supabaseAdmin
      .from("reservations")
      .update(patch)
      .eq("id", booking.id)
      .eq("management_token_hash", await hashBookingToken(data.token))
      .eq("status", booking.status)
      .eq("reservation_start", booking.reservation_start)
      .select(
        "id, reservation_number, status, reservation_start, customer_name, customer_phone, customer_email, party_size, notes, source",
      )
      .single();
    if (error) throw new Error(error.message);

    if (updated.customer_email.trim()) {
      const { data: rest } = await supabaseAdmin
        .from("restaurants")
        .select("name, phone, timezone, address_line1, suburb, state")
        .eq("id", booking.restaurant_id)
        .maybeSingle();
      if (rest) {
        const { sendGuestBookingEmail } = await import("@/lib/reservation-guest-email.server");
        await sendGuestBookingEmail({
          reservationId: updated.id,
          reservationNumber: updated.reservation_number,
          status:
            data.action === "cancel"
              ? "cancelled"
              : updated.status === "pending"
                ? "pending"
                : "rescheduled",
          reservationStart: updated.reservation_start,
          partySize: updated.party_size,
          customerName: updated.customer_name,
          customerEmail: updated.customer_email,
          notes: updated.notes,
          managementToken: data.action === "cancel" ? undefined : data.token,
          source: updated.source,
          restaurant: rest,
        });
      }
    }

    const { emitGhlEvent } = await import("@/lib/ghl-outbound.server");
    await emitGhlEvent(booking.restaurant_id, "reservation.status_changed", {
      reservation_id: updated.id,
      reservation_number: updated.reservation_number,
      status: updated.status,
      customer_name: updated.customer_name,
      customer_phone: updated.customer_phone,
      reservation_start: updated.reservation_start,
      party_size: updated.party_size,
      changed_by: "guest",
    });

    return { status: updated.status, reservation_start: updated.reservation_start };
  });

export const createGuestManagementLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid(), reservationId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: booking, error } = await context.supabase
      .from("reservations")
      .select("id, reservation_start")
      .eq("restaurant_id", data.restaurantId)
      .eq("id", data.reservationId)
      .single();
    if (error) throw new Error(error.message);
    const { issueBookingToken } = await import("./reservation-management.server");
    return { token: await issueBookingToken(booking.id, booking.reservation_start) };
  });
