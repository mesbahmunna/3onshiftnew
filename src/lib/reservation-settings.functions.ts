import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function requireReservationAccess(restaurantId: string) {
  const { checkServiceAccess } = await import("@/lib/subscriptions.server");
  const decision = await checkServiceAccess(restaurantId, "reservations");
  if (!decision.allowed) {
    throw new Error("Not available in your plan. Please contact us to upgrade.");
  }
}

const restaurantInput = z.object({ restaurantId: z.string().uuid() });
export const getReservationExtras = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const [areas, dates] = await Promise.all([
      context.supabase.from("seating_areas").select("*").eq("restaurant_id", data.restaurantId).order("name"),
      context.supabase.from("reservation_special_dates").select("*").eq("restaurant_id", data.restaurantId).order("date"),
    ]);
    if (areas.error) throw new Error(areas.error.message);
    if (dates.error) throw new Error(dates.error.message);
    return { areas: areas.data, dates: dates.data };
  });

export const saveSeatingArea = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid(), id: z.string().uuid().optional(), name: z.string().trim().min(1).max(120), capacity: z.number().int().min(1).max(1000), active: z.boolean() }))
  .handler(async ({ data, context }) => {
    await requireReservationAccess(data.restaurantId);
    const row = { restaurant_id: data.restaurantId, name: data.name, capacity: data.capacity, active: data.active };
    const result = data.id
      ? await context.supabase.from("seating_areas").update(row).eq("id", data.id).eq("restaurant_id", data.restaurantId).select("*").single()
      : await context.supabase.from("seating_areas").insert(row).select("*").single();
    if (result.error) throw new Error(result.error.message);
    return result.data;
  });

export const saveSpecialDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid(), date: z.iso.date(), label: z.string().trim().max(120), is_closed: z.boolean(), open_time: z.string().regex(/^\d{2}:\d{2}$/).nullable(), close_time: z.string().regex(/^\d{2}:\d{2}$/).nullable() }).refine((data) => data.is_closed || (data.open_time !== null && data.close_time !== null && data.close_time > data.open_time), "Enter opening and closing times in order"))
  .handler(async ({ data, context }) => {
    await requireReservationAccess(data.restaurantId);
    const { restaurantId, ...row } = data;
    const result = await context.supabase.from("reservation_special_dates").upsert({ ...row, restaurant_id: restaurantId }, { onConflict: "restaurant_id,date" }).select("*").single();
    if (result.error) throw new Error(result.error.message);
    return result.data;
  });

export const removeSpecialDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator(z.object({ restaurantId: z.string().uuid(), id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireReservationAccess(data.restaurantId);
    const { error } = await context.supabase.from("reservation_special_dates").delete().eq("id", data.id).eq("restaurant_id", data.restaurantId);
    if (error) throw new Error(error.message);
    return { success: true };
  });