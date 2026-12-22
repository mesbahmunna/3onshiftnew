import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const restaurantInput = z.object({ restaurantId: z.string().uuid() });

export const getEnquiriesWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const [{ data: enquiries, error: enqError }, { data: calls, error: callsError }] =
      await Promise.all([
        context.supabase
          .from("callback_requests")
          .select(
            "*, call:calls!callback_requests_call_id_fkey(id, direction, access_source, purpose, summary, transcript, usage_seconds, started_at, outcome, call_recordings(id, status, duration_seconds, expires_at))",
          )
          .eq("restaurant_id", data.restaurantId)
          .order("created_at", { ascending: false })
          .limit(200),
        context.supabase
          .from("calls")
          .select("*, call_recordings(id, status, duration_seconds, expires_at)")
          .eq("restaurant_id", data.restaurantId)
          .order("started_at", { ascending: false })
          .limit(200),
      ]);

    if (enqError) throw new Error(enqError.message);
    if (callsError) throw new Error(callsError.message);

    const callIds = (calls ?? []).map((c) => c.id);
    const [ordersRes, reservationsRes, callbacksRes] =
      callIds.length > 0
        ? await Promise.all([
            context.supabase
              .from("orders")
              .select("id, call_id, order_number")
              .in("call_id", callIds),
            context.supabase
              .from("reservations")
              .select("id, call_id, reservation_number")
              .in("call_id", callIds),
            context.supabase
              .from("callback_requests")
              .select("id, call_id, status")
              .in("call_id", callIds),
          ])
        : [{ data: [] }, { data: [] }, { data: [] }];

    const ordersByCall = new Map<string, { id: string; order_number: string }[]>();
    for (const row of ordersRes.data ?? []) {
      if (!row.call_id) continue;
      const list = ordersByCall.get(row.call_id) ?? [];
      list.push({ id: row.id, order_number: row.order_number });
      ordersByCall.set(row.call_id, list);
    }

    const reservationsByCall = new Map<string, { id: string; reservation_number: string }[]>();
    for (const row of reservationsRes.data ?? []) {
      if (!row.call_id) continue;
      const list = reservationsByCall.get(row.call_id) ?? [];
      list.push({ id: row.id, reservation_number: row.reservation_number });
      reservationsByCall.set(row.call_id, list);
    }

    const enquiriesByCall = new Map<string, { id: string; status: string }[]>();
    for (const row of callbacksRes.data ?? []) {
      if (!row.call_id) continue;
      const list = enquiriesByCall.get(row.call_id) ?? [];
      list.push({ id: row.id, status: row.status });
      enquiriesByCall.set(row.call_id, list);
    }

    return {
      enquiries: enquiries ?? [],
      conversations: (calls ?? []).map((call) => ({
        ...call,
        orders: ordersByCall.get(call.id) ?? [],
        reservations: reservationsByCall.get(call.id) ?? [],
        enquiries: enquiriesByCall.get(call.id) ?? [],
      })),
    };
  });

export const updateEnquiryStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      enquiryId: z.string().uuid(),
      restaurantId: z.string().uuid(),
      target: z.enum(["unsolved", "solved"]),
      resolutionNote: z.string().trim().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const isSolved = data.target === "solved";
    const patch = {
      status: isSolved ? "closed" : "new",
      auto_resolved: false,
      resolved_at: isSolved ? new Date().toISOString() : null,
      resolved_by: isSolved ? context.userId : null,
      ...(data.resolutionNote !== undefined ? { resolution_note: data.resolutionNote } : {}),
    };

    const { data: updated, error } = await context.supabase
      .from("callback_requests")
      .update(patch)
      .eq("id", data.enquiryId)
      .eq("restaurant_id", data.restaurantId)
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return updated;
  });
