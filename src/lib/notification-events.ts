// One list of every notification the restaurant team can receive, used by the bell, the settings table and tests.
export type NotificationGroup =
  | "orders"
  | "reservations"
  | "calls"
  | "phone"
  | "payouts"
  | "team";
export type NotificationAudience = "everyone" | "owners";
export type NotificationChannels = { in_app: boolean; email: boolean; sound: boolean };

export type NotificationEvent = {
  key: string;
  group: NotificationGroup;
  label: string;
  description: string;
  audience: NotificationAudience;
  defaults: NotificationChannels;
};

export const NOTIFICATION_GROUP_LABELS: Record<NotificationGroup, string> = {
  orders: "Orders",
  reservations: "Reservations",
  calls: "Calls",
  phone: "Phone and AI",
  payouts: "Payouts and money",
  team: "Team",
};

const on = { in_app: true, email: true, sound: true } as const;
const quiet = { in_app: true, email: false, sound: false } as const;
const urgent = { in_app: true, email: true, sound: true } as const;
const ownerAlert = { in_app: true, email: true, sound: false } as const;

export const NOTIFICATION_EVENTS: readonly NotificationEvent[] = [
  { key: "order.new", group: "orders", label: "New order", description: "A customer places a pickup or delivery order.", audience: "everyone", defaults: on },
  { key: "order.cancelled", group: "orders", label: "Order cancelled", description: "An order is cancelled.", audience: "everyone", defaults: on },
  { key: "order.paid", group: "orders", label: "Order paid online", description: "A customer pays for an order through the link in their text.", audience: "owners", defaults: on },
  { key: "order.refunded", group: "orders", label: "Order payment refunded", description: "An online order payment is refunded in full.", audience: "owners", defaults: quiet },
  { key: "reservation.new", group: "reservations", label: "New reservation", description: "A booking is confirmed straight away.", audience: "everyone", defaults: on },
  { key: "reservation.request", group: "reservations", label: "Booking request to approve", description: "A guest asks for a table and waits for your answer.", audience: "everyone", defaults: urgent },
  { key: "reservation.changed", group: "reservations", label: "Reservation changed", description: "The time or number of guests changes.", audience: "everyone", defaults: on },
  { key: "reservation.cancelled", group: "reservations", label: "Reservation cancelled", description: "A booking is cancelled.", audience: "everyone", defaults: on },
  { key: "call.callback", group: "calls", label: "Callback requested", description: "A caller asks for someone to ring them back.", audience: "everyone", defaults: urgent },
  { key: "phone.ai_paused", group: "phone", label: "AI receptionist paused or resumed", description: "Someone switches the AI receptionist off or on.", audience: "everyone", defaults: quiet },
  { key: "phone.number_changed", group: "phone", label: "AI number assigned or removed", description: "The number your AI answers on changes.", audience: "owners", defaults: ownerAlert },
  { key: "payout.verified", group: "payouts", label: "Payout account verified", description: "Stripe finishes checking your payout account.", audience: "owners", defaults: ownerAlert },
  { key: "payout.needs_action", group: "payouts", label: "Stripe needs more details", description: "Your payout account needs attention.", audience: "owners", defaults: ownerAlert },
  { key: "team.changed", group: "team", label: "Team member added or removed", description: "Someone gains or loses access to this restaurant.", audience: "owners", defaults: ownerAlert },
];

export type AdminBillingEventKey =
  | "subscription.started"
  | "subscription.renewal_paid"
  | "subscription.upgraded"
  | "subscription.downgrade"
  | "subscription.cancellation"
  | "subscription.ended"
  | "subscription.payment_issue"
  | "subscription.refund"
  | "subscription.sync_failed";

export const ADMIN_BILLING_EVENTS: ReadonlyArray<{
  key: AdminBillingEventKey;
  label: string;
  description: string;
  defaultInApp: boolean;
  defaultEmail: boolean;
}> = [
  { key: "subscription.started", label: "Subscription started", description: "New paid restaurant subscription confirmed.", defaultInApp: true, defaultEmail: true },
  { key: "subscription.renewal_paid", label: "Renewal paid", description: "Recurring invoice paid.", defaultInApp: true, defaultEmail: false },
  { key: "subscription.upgraded", label: "Upgrade completed", description: "Restaurant upgraded to a higher plan.", defaultInApp: true, defaultEmail: false },
  { key: "subscription.downgrade", label: "Downgrade scheduled or applied", description: "Scheduled downgrade recorded or activated.", defaultInApp: true, defaultEmail: false },
  { key: "subscription.cancellation", label: "Cancellation scheduled or undone", description: "Owner cancelled renewal or reversed cancellation.", defaultInApp: true, defaultEmail: false },
  { key: "subscription.ended", label: "Subscription ended", description: "Subscription ended at period close or unpaid cutoff.", defaultInApp: true, defaultEmail: true },
  { key: "subscription.payment_issue", label: "Payment failed or recovered", description: "Renewal payment failed or recovered.", defaultInApp: true, defaultEmail: true },
  { key: "subscription.refund", label: "Subscription refund confirmed", description: "Stripe confirmed a subscription refund.", defaultInApp: true, defaultEmail: true },
  { key: "subscription.sync_failed", label: "Billing synchronisation failure", description: "Webhook or Stripe reconciliation failed to sync state.", defaultInApp: true, defaultEmail: true },
];

export type NotificationRole = "owner" | "staff" | null;
export type SavedPreference = { event_key: string; in_app: boolean; email: boolean; sound: boolean };

/** Events this person can receive: money, number and team events go to owners only. */
export function eventsForRole(role: NotificationRole): NotificationEvent[] {
  return NOTIFICATION_EVENTS.filter((event) => event.audience === "everyone" || role === "owner");
}

/** A person's choice for one event: what they saved, otherwise the recommended setting. */
export function channelsFor(eventKey: string, saved: readonly SavedPreference[]): NotificationChannels {
  const row = saved.find((item) => item.event_key === eventKey);
  if (row) return { in_app: row.in_app, email: row.email, sound: row.sound };
  const event = NOTIFICATION_EVENTS.find((item) => item.key === eventKey);
  return event ? { ...event.defaults } : { in_app: true, email: false, sound: false };
}

export function groupedEvents(role: NotificationRole): { group: NotificationGroup; label: string; events: NotificationEvent[] }[] {
  const events = eventsForRole(role);
  return (Object.keys(NOTIFICATION_GROUP_LABELS) as NotificationGroup[])
    .map((group) => ({ group, label: NOTIFICATION_GROUP_LABELS[group], events: events.filter((event) => event.group === group) }))
    .filter((entry) => entry.events.length > 0);
}

export function eventGroup(eventKey: string): NotificationGroup | null {
  return NOTIFICATION_EVENTS.find((item) => item.key === eventKey)?.group ?? null;
}

export function eventLabel(eventKey: string): string {
  return NOTIFICATION_EVENTS.find((item) => item.key === eventKey)?.label ?? "Notification";
}
