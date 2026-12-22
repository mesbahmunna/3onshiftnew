import { canGuestChangeBooking } from "./reservation-rules";

export async function hashBookingToken(token: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function issueBookingToken(reservationId: string, start: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const token = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const { error } = await supabaseAdmin
    .from("reservations")
    .update({
      management_token_hash: await hashBookingToken(token),
      management_token_expires_at: new Date(new Date(start).getTime() + 86_400_000).toISOString(),
    })
    .eq("id", reservationId);
  if (error) throw new Error(error.message);
  return token;
}

export async function loadManagedBooking(token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: booking, error } = await supabaseAdmin
    .from("reservations")
    .select(
      "id, restaurant_id, reservation_number, reservation_start, party_size, status, management_token_expires_at",
    )
    .eq("management_token_hash", await hashBookingToken(token))
    .maybeSingle();
  if (
    error ||
    !booking ||
    !booking.management_token_expires_at ||
    new Date(booking.management_token_expires_at).getTime() <= Date.now()
  )
    throw new Error("This booking link is invalid or has expired. Please contact the restaurant.");
  const { data: restaurant, error: restaurantError } = await supabaseAdmin
    .from("restaurants")
    .select(
      "id, name, slug, timezone, reservation_self_service_enabled, reservation_change_notice_minutes, reservation_requires_approval",
    )
    .eq("id", booking.restaurant_id)
    .single();
  if (restaurantError) throw new Error(restaurantError.message);
  return {
    booking,
    restaurant,
    canChange: canGuestChangeBooking({
      enabled: restaurant.reservation_self_service_enabled,
      status: booking.status,
      start: booking.reservation_start,
      noticeMinutes: restaurant.reservation_change_notice_minutes,
    }),
  };
}
