// Saves one billing alert per real event for admins, and alerts the restaurant's owners. Server only.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import type { StripeEnv } from "@/lib/stripe.server";

export type BillingNotice = {
  env: StripeEnv;
  eventKey: string;
  stripeEventId: string;
  restaurantId: string | null;
  title: string;
  body: string;
  metadata?: Record<string, Json>;
  /** Sync failures carry technical detail and go to admins only. */
  adminOnly?: boolean;
};

function inAppOff(events: Json, eventKey: string): boolean {
  if (typeof events !== "object" || events === null || Array.isArray(events)) return false;
  const choice = events[eventKey];
  return typeof choice === "object" && choice !== null && !Array.isArray(choice) && choice["in_app"] === false;
}

/** Never throws: an alert must not undo or retry the billing change it describes. */
export async function notifyBilling(notice: BillingNotice): Promise<void> {
  try {
    const { data: settings } = await supabaseAdmin
      .from("platform_settings")
      .select("billing_notification_events")
      .eq("id", true)
      .maybeSingle();
    const muted = settings ? inAppOff(settings.billing_notification_events, notice.eventKey) : false;
    const title = notice.env === "sandbox" ? `[Test] ${notice.title}` : notice.title;
    // The unique key on this table is what makes an event alert exactly once, for admins and owners.
    const saved = await supabaseAdmin.from("admin_billing_notifications").insert({
      environment: notice.env,
      event_key: notice.eventKey,
      restaurant_id: notice.restaurantId,
      stripe_event_id: notice.stripeEventId,
      title,
      body: notice.body,
      metadata: { ...(notice.metadata ?? {}), muted },
      is_read: muted,
    });
    if (saved.error) {
      if (saved.error.code !== "23505") console.error("Billing alert not saved:", saved.error.message);
      return;
    }
    if (notice.adminOnly || !notice.restaurantId) return;
    const owner = await supabaseAdmin.rpc("notify_restaurant", {
      _restaurant_id: notice.restaurantId,
      _event: notice.eventKey,
      _title: title,
      _body: notice.body,
      _link: "/settings?tab=subscription",
      _owners_only: true,
    });
    if (owner.error) console.error("Owner billing alert failed:", owner.error.message);
  } catch (error) {
    console.error("Billing alert failed:", error instanceof Error ? error.message : "unknown");
  }
}
