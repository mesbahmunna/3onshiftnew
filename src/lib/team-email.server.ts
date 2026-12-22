// Emails one saved team alert to the restaurant team and the 3onShift admin. Server only; never emails customers.
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendTemplateEmail } from "@/lib/email-templates/send-email";
import type { SavedPreference } from "@/lib/notification-events";
import {
  callbackEmailDetails,
  memberWantsEmail,
  orderEmailDetails,
  reservationEmailDetails,
  teamEmailLink,
  teamEmailRecipients,
  type TeamEmailDetails,
  type TeamEmailMember,
} from "@/lib/team-email";

export const teamEmailPayload = z.object({
  event_id: z.string().uuid(),
  restaurant_id: z.string().uuid(),
  event: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  body: z.string().max(600),
  link: z.string().max(200),
  owners_only: z.boolean(),
  record_id: z.string().uuid().nullable(),
});
export type TeamEmailPayload = z.infer<typeof teamEmailPayload>;

async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Only the database's own announcement carries the pass saved beside the hook address. */
export async function isTeamEmailHookCaller(token: string | null): Promise<boolean> {
  if (!token) return false;
  const { data } = await supabaseAdmin
    .from("internal_hooks")
    .select("token")
    .eq("name", "team_email")
    .maybeSingle();
  if (!data?.token) return false;
  return (await digest(token)) === (await digest(data.token));
}

const EMPTY: TeamEmailDetails = { rows: [], items: [], totals: [], isTest: false };
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadDetails(payload: TeamEmailPayload, timezone: string): Promise<TeamEmailDetails> {
  if (!payload.record_id) return EMPTY;
  if (payload.event.startsWith("order.")) {
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select(
        "order_number, order_type, status, customer_name, customer_phone, requested_at, delivery_address, delivery_suburb, delivery_postcode, notes, subtotal_cents, delivery_fee_cents, total_cents, payment_status, source",
      )
      .eq("id", payload.record_id)
      .eq("restaurant_id", payload.restaurant_id)
      .maybeSingle();
    if (!order) return EMPTY;
    // A new order's lines are saved just after the order itself, so give them a moment to arrive.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const { data: items } = await supabaseAdmin
        .from("order_items")
        .select("name, quantity, options, notes, line_total_cents")
        .eq("order_id", payload.record_id)
        .order("created_at");
      if ((items && items.length > 0) || payload.event !== "order.new" || attempt === 3)
        return orderEmailDetails(order, items ?? [], timezone);
      await pause(700);
    }
    return orderEmailDetails(order, [], timezone);
  }
  if (payload.event.startsWith("reservation.")) {
    const { data: booking } = await supabaseAdmin
      .from("reservations")
      .select(
        "reservation_number, customer_name, customer_phone, customer_email, reservation_start, party_size, notes, custom_answer, status, source",
      )
      .eq("id", payload.record_id)
      .eq("restaurant_id", payload.restaurant_id)
      .maybeSingle();
    return booking ? reservationEmailDetails(booking, timezone) : EMPTY;
  }
  if (payload.event === "call.callback") {
    const { data: callback } = await supabaseAdmin
      .from("callback_requests")
      .select("customer_name, customer_phone, reason")
      .eq("id", payload.record_id)
      .eq("restaurant_id", payload.restaurant_id)
      .maybeSingle();
    return callback ? callbackEmailDetails(callback) : EMPTY;
  }
  return EMPTY;
}

async function loadMembers(payload: TeamEmailPayload): Promise<TeamEmailMember[]> {
  const [{ data: roles }, { data: saved }] = await Promise.all([
    supabaseAdmin
      .from("user_roles")
      .select("user_id, role")
      .eq("restaurant_id", payload.restaurant_id),
    supabaseAdmin
      .from("notification_preferences")
      .select("user_id, event_key, in_app, email, sound")
      .eq("restaurant_id", payload.restaurant_id)
      .eq("event_key", payload.event),
  ]);
  const byUser = new Map<string, TeamEmailMember>();
  for (const row of roles ?? []) {
    if (row.role !== "owner" && row.role !== "staff") continue;
    const current = byUser.get(row.user_id);
    if (current && current.role === "owner") continue;
    const choices: SavedPreference[] = (saved ?? []).filter((item) => item.user_id === row.user_id);
    byUser.set(row.user_id, { userId: row.user_id, role: row.role, email: null, saved: choices });
  }
  const members = [...byUser.values()];
  // Only look up the sign-in address of people who will actually be emailed.
  await Promise.all(
    members
      .filter((member) => memberWantsEmail(member, payload.event, payload.owners_only))
      .map(async (member) => {
        const { data } = await supabaseAdmin.auth.admin.getUserById(member.userId);
        member.email = data.user?.email ?? null;
      }),
  );
  return members;
}

export type TeamEmailOutcome = { sent: number; failed: number; skipped: number };

/** Never throws: a failed email must not disturb the order, booking or alert it describes. */
export async function deliverTeamEmail(payload: TeamEmailPayload): Promise<TeamEmailOutcome> {
  const outcome: TeamEmailOutcome = { sent: 0, failed: 0, skipped: 0 };
  try {
    const [{ data: restaurant }, { data: settings }] = await Promise.all([
      supabaseAdmin
        .from("restaurants")
        .select("name, notification_email, timezone")
        .eq("id", payload.restaurant_id)
        .maybeSingle(),
      supabaseAdmin
        .from("platform_settings")
        .select("billing_notification_email")
        .eq("id", true)
        .maybeSingle(),
    ]);
    if (!restaurant) return outcome;
    const [details, members] = await Promise.all([
      loadDetails(payload, restaurant.timezone),
      loadMembers(payload),
    ]);
    const recipients = teamEmailRecipients({
      eventKey: payload.event,
      ownersOnly: payload.owners_only,
      members,
      inboxEmail: restaurant.notification_email,
      adminEmail: settings?.billing_notification_email ?? null,
    });
    const results = await Promise.allSettled(
      recipients.map(async (recipient) => {
        const button = teamEmailLink(recipient.audience, payload.link);
        const result = await sendTemplateEmail("team-alert", recipient.to, {
          templateData: {
            restaurantName: restaurant.name,
            title: payload.title,
            summary: payload.body,
            rows: details.rows,
            items: details.items,
            totals: details.totals,
            isTest: details.isTest,
            audience: recipient.audience,
            buttonUrl: button.url,
            buttonLabel: button.label,
          },
          idempotencyKey: `team-alert-${payload.event_id}-${recipient.key}`,
        });
        return { recipient, result };
      }),
    );

    for (const item of results) {
      if (item.status === "fulfilled") {
        if (item.value.result.sent) outcome.sent += 1;
        else outcome.skipped += 1;
      } else {
        outcome.failed += 1;
        console.error(
          "Team email failed:",
          payload.event,
          item.reason instanceof Error ? item.reason.message : "unknown",
        );
      }
    }
  } catch (error) {
    console.error(
      "Team email could not be prepared:",
      payload.event,
      error instanceof Error ? error.message : "unknown",
    );
  }
  return outcome;
}
