import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const getManagedBooking = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: tokenSchema }))
  .handler(async ({ data }) => {
    const { loadManagedBooking } = await import("./reservation-management.server");
    const { booking, restaurant, canChange } = await loadManagedBooking(data.token);
    return { number: booking.reservation_number, start: booking.reservation_start, partySize: booking.party_size, status: booking.status, restaurantName: restaurant.name, slug: restaurant.slug, timezone: restaurant.timezone, canChange };
  });

export const changeManagedBooking = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: tokenSchema, action: z.enum(["cancel", "reschedule"]), start: z.string().datetime().optional() }))
  .handler(async ({ data }) => {
    const { loadManagedBooking, hashBookingToken } = await import("./reservation-management.server");
    const { booking, restaurant, canChange } = await loadManagedBooking(data.token);
    if (!canChange) throw new Error("Online changes are closed for this booking. Please contact the restaurant.");
    if (data.action === "reschedule" && !data.start) throw new Error("Choose a new date and time.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const patch = data.action === "cancel" ? { status: "cancelled" as const } : {
      reservation_start: data.start ?? booking.reservation_start,
      status: restaurant.reservation_requires_approval ? "pending" as const : "confirmed" as const,
      management_token_expires_at: new Date(new Date(data.start ?? booking.reservation_start).getTime() + 86_400_000).toISOString(),
    };
    const { data: updated, error } = await supabaseAdmin.from("reservations").update(patch)
      .eq("id", booking.id).eq("management_token_hash", await hashBookingToken(data.token))
      .eq("status", booking.status).eq("reservation_start", booking.reservation_start)
      .select("status, reservation_start").single();
    if (error) throw new Error(error.message);
    return updated;
  });

export const createGuestManagementLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid(), reservationId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: booking, error } = await context.supabase.from("reservations")
      .select("id, reservation_start").eq("restaurant_id", data.restaurantId).eq("id", data.reservationId).single();
    if (error) throw new Error(error.message);
    const { issueBookingToken } = await import("./reservation-management.server");
    return { token: await issueBookingToken(booking.id, booking.reservation_start) };
  });