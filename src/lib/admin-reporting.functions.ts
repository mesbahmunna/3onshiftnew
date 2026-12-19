import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { adminCan } from "@/lib/admin";
import { requireAdminAccess } from "@/lib/admin-audit.server";
import { OVERVIEW_PERIODS } from "@/lib/admin-overview";
import { REPORT_MODES, REPORT_TIMEZONES } from "@/lib/admin-reporting";
import { readBusinessReport, readHealthReport, readOperationsReport } from "@/lib/admin-reporting.server";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const filters = z.object({
  period: z.enum(OVERVIEW_PERIODS),
  from: date.optional(),
  to: date.optional(),
  timeZone: z.enum(REPORT_TIMEZONES),
  mode: z.enum(REPORT_MODES),
  restaurantId: z.string().uuid().optional(),
});

/** Operations tab. Any admin; contains no money figures. */
export const getOperationsReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(filters)
  .handler(async ({ data, context }) => {
    const { db, level } = await requireAdminAccess(context.userId);
    return readOperationsReport(db, data, adminCan(level, "finance"));
  });

/** Business overview tab. Full admins only: the check runs before anything is read. */
export const getBusinessReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(filters)
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId, "finance");
    return readBusinessReport(db, data);
  });

/** AI & System Health tab. Any admin. */
export const getHealthReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid().optional() }))
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    return readHealthReport(db, data.restaurantId);
  });

/** Names for the admin restaurant search and the dashboard restaurant filter. Any admin. */
export const listAdminRestaurantNames = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const { data, error } = await db.from("restaurants").select("id, name, suburb, state").order("name");
    if (error) throw new Error("Could not load restaurants");
    return data;
  });
