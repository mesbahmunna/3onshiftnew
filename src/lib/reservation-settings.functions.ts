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
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const [areas, dates] = await Promise.all([
      context.supabase
        .from("seating_areas")
        .select("*")
        .eq("restaurant_id", data.restaurantId)
        .order("name"),
      context.supabase
        .from("reservation_special_dates")
        .select("*")
        .eq("restaurant_id", data.restaurantId)
        .order("date"),
    ]);
    if (areas.error) throw new Error(areas.error.message);
    if (dates.error) throw new Error(dates.error.message);
    return { areas: areas.data, dates: dates.data };
  });

export const saveSeatingArea = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      id: z.string().uuid().optional(),
      name: z.string().trim().min(1).max(120),
      capacity: z.number().int().min(1).max(1000),
      active: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireReservationAccess(data.restaurantId);
    const row = {
      restaurant_id: data.restaurantId,
      name: data.name,
      capacity: data.capacity,
      active: data.active,
    };
    const result = data.id
      ? await context.supabase
          .from("seating_areas")
          .update(row)
          .eq("id", data.id)
          .eq("restaurant_id", data.restaurantId)
          .select("*")
          .single()
      : await context.supabase.from("seating_areas").insert(row).select("*").single();
    if (result.error) throw new Error(result.error.message);
    return result.data;
  });

export const saveSpecialDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({
        restaurantId: z.string().uuid(),
        date: z.iso.date(),
        label: z.string().trim().max(120),
        is_closed: z.boolean(),
        open_time: z
          .string()
          .regex(/^\d{2}:\d{2}$/)
          .nullable(),
        close_time: z
          .string()
          .regex(/^\d{2}:\d{2}$/)
          .nullable(),
      })
      .refine(
        (data) =>
          data.is_closed ||
          (data.open_time !== null && data.close_time !== null && data.close_time > data.open_time),
        "Enter opening and closing times in order",
      ),
  )
  .handler(async ({ data, context }) => {
    await requireReservationAccess(data.restaurantId);
    const { restaurantId, ...row } = data;
    const result = await context.supabase
      .from("reservation_special_dates")
      .upsert({ ...row, restaurant_id: restaurantId }, { onConflict: "restaurant_id,date" })
      .select("*")
      .single();
    if (result.error) throw new Error(result.error.message);
    return result.data;
  });

export const removeSpecialDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid(), id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireReservationAccess(data.restaurantId);
    const { error } = await context.supabase
      .from("reservation_special_dates")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

const specialDateRowSchema = z
  .object({
    date: z.iso.date(),
    label: z.string().trim().max(120),
    is_closed: z.boolean(),
    open_time: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
    close_time: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
  })
  .refine(
    (row) =>
      row.is_closed ||
      (row.open_time !== null && row.close_time !== null && row.close_time > row.open_time),
    "Enter opening and closing times in order",
  );

export const saveSpecialDatesBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      dates: z.array(specialDateRowSchema).max(200),
      removedIds: z.array(z.string().uuid()).max(200).default([]),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireReservationAccess(data.restaurantId);

    if (data.removedIds.length > 0) {
      const { error: delError } = await context.supabase
        .from("reservation_special_dates")
        .delete()
        .eq("restaurant_id", data.restaurantId)
        .in("id", data.removedIds);
      if (delError) throw new Error(delError.message);
    }

    if (data.dates.length > 0) {
      // Deduplicate by date so the last row wins cleanly if a user picks the same date twice.
      const byDate = new Map<string, z.infer<typeof specialDateRowSchema>>();
      for (const item of data.dates) {
        byDate.set(item.date, {
          ...item,
          open_time: item.is_closed ? null : item.open_time,
          close_time: item.is_closed ? null : item.close_time,
        });
      }
      const rows = [...byDate.values()].map((row) => ({
        ...row,
        restaurant_id: data.restaurantId,
      }));
      const { error: upsertError } = await context.supabase
        .from("reservation_special_dates")
        .upsert(rows, { onConflict: "restaurant_id,date" });
      if (upsertError) throw new Error(upsertError.message);
    }

    const { data: fresh, error: fetchError } = await context.supabase
      .from("reservation_special_dates")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .order("date");
    if (fetchError) throw new Error(fetchError.message);
    return fresh;
  });
