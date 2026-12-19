import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdminAccess } from "@/lib/admin-audit.server";
import {
  OVERVIEW_PERIODS,
  PLATFORM_TIMEZONE,
  isUsageSpike,
  overviewRange,
} from "@/lib/admin-overview";

const usageRow = z.object({
  id: z.string(),
  all_calls: z.coerce.number(),
  usage_seconds: z.coerce.number(),
});
const usageSchema = z.object({ restaurants: z.array(usageRow) });

/** AI minutes and calls per restaurant for a period, test calls included, with the period before. */
export const getAdminUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ period: z.enum(OVERVIEW_PERIODS) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const range = overviewRange(data.period, new Date());
    const [current, previous, { data: restaurants }] = await Promise.all([
      db.rpc("admin_overview_stats", {
        _from: range.from.toISOString(),
        _to: range.to.toISOString(),
        _tz: PLATFORM_TIMEZONE,
      }),
      db.rpc("admin_overview_stats", {
        _from: range.previousFrom.toISOString(),
        _to: range.previousTo.toISOString(),
        _tz: PLATFORM_TIMEZONE,
      }),
      db.from("restaurants").select("id, name, phone_number, ai_paused"),
    ]);
    if (current.error || previous.error) throw new Error("Could not load AI usage");
    const now = usageSchema.parse(current.data).restaurants;
    const before = new Map(
      usageSchema.parse(previous.data).restaurants.map((row) => [row.id, row.usage_seconds]),
    );
    const info = new Map((restaurants ?? []).map((row) => [row.id, row]));
    const rows = now
      .map((row) => {
        const minutes = Math.round(row.usage_seconds / 60);
        const previousMinutes = Math.round((before.get(row.id) ?? 0) / 60);
        return {
          id: row.id,
          name: info.get(row.id)?.name ?? "Restaurant",
          hasNumber: Boolean(info.get(row.id)?.phone_number),
          aiPaused: Boolean(info.get(row.id)?.ai_paused),
          calls: row.all_calls,
          minutes,
          previousMinutes,
          unusual: isUsageSpike(minutes, previousMinutes),
        };
      })
      .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
    return {
      rows,
      totalMinutes: rows.reduce((sum, row) => sum + row.minutes, 0),
      totalCalls: rows.reduce((sum, row) => sum + row.calls, 0),
      previousTotalMinutes: rows.reduce((sum, row) => sum + row.previousMinutes, 0),
    };
  });
