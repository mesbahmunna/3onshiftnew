// Pure rules for the emails sent to the restaurant team and the 3onShift admin. No customer emails.
import { channelsFor, type SavedPreference } from "@/lib/notification-events";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";
import { formatAud, formatDateTime } from "@/lib/format";

export const TEAM_EMAIL_ORIGIN = PHONE_PUBLIC_ORIGIN;

export type TeamEmailMember = {
  userId: string;
  role: "owner" | "staff";
  email: string | null;
  saved: readonly SavedPreference[];
};
export type TeamEmailRecipient = { to: string; audience: "restaurant" | "admin"; key: string };
export type TeamEmailRow = { label: string; value: string };
export type TeamEmailItem = { quantity: number; name: string; detail: string; total: string };
export type TeamEmailDetails = {
  rows: TeamEmailRow[];
  items: TeamEmailItem[];
  totals: TeamEmailRow[];
  isTest: boolean;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (value: string | null | undefined) => {
  const email = (value ?? "").trim().toLowerCase();
  return EMAIL.test(email) ? email : null;
};

/** Whether this person's own Email choice (saved, otherwise the recommended one) is on for the event. */
export function memberWantsEmail(
  member: TeamEmailMember,
  eventKey: string,
  ownersOnly: boolean,
): boolean {
  if (ownersOnly && member.role !== "owner") return false;
  return channelsFor(eventKey, member.saved).email;
}

/**
 * Who is emailed for one alert, each address once:
 * team members whose Email choice is on, the restaurant's notification address
 * (unless the alert is for owners only or every owner switched it off), and the admin address for every alert.
 */
export function teamEmailRecipients(input: {
  eventKey: string;
  ownersOnly: boolean;
  members: readonly TeamEmailMember[];
  inboxEmail: string | null;
  adminEmail: string | null;
}): TeamEmailRecipient[] {
  const seen = new Set<string>();
  const out: TeamEmailRecipient[] = [];
  const add = (
    address: string | null | undefined,
    audience: TeamEmailRecipient["audience"],
    key: string,
  ) => {
    const to = clean(address);
    if (!to || seen.has(to)) return;
    seen.add(to);
    out.push({ to, audience, key });
  };
  const owners = input.members.filter((member) => member.role === "owner");
  const ownerWants = owners.some((member) =>
    memberWantsEmail(member, input.eventKey, input.ownersOnly),
  );
  if (
    !input.ownersOnly &&
    (owners.length === 0 ? channelsFor(input.eventKey, []).email : ownerWants)
  ) {
    add(input.inboxEmail, "restaurant", "inbox");
  }
  for (const member of input.members) {
    if (memberWantsEmail(member, input.eventKey, input.ownersOnly))
      add(member.email, "restaurant", `m-${member.userId}`);
  }
  add(input.adminEmail, "admin", "admin");
  return out;
}

const PAYMENT_LABELS: Record<string, string> = {
  paid: "Paid online",
  link_sent: "Payment link sent, not paid yet",
  refunded: "Refunded",
  unpaid: "Not paid online (pay on pickup or delivery)",
};

function optionNames(options: unknown): string[] {
  if (!Array.isArray(options)) return [];
  return options.flatMap((option) =>
    typeof option === "object" &&
    option !== null &&
    "name" in option &&
    typeof option.name === "string"
      ? [option.name]
      : [],
  );
}

export type OrderForEmail = {
  order_number: string;
  order_type: string;
  status: string;
  customer_name: string | null;
  customer_phone: string | null;
  requested_at: string | null;
  delivery_address: string | null;
  delivery_suburb: string | null;
  delivery_postcode: string | null;
  notes: string | null;
  subtotal_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  payment_status: string;
  source: string;
};
export type OrderItemForEmail = {
  name: string;
  quantity: number;
  options: unknown;
  notes: string | null;
  line_total_cents: number;
};

export function orderEmailDetails(
  order: OrderForEmail,
  items: readonly OrderItemForEmail[],
  timezone: string,
): TeamEmailDetails {
  const delivery = order.order_type === "delivery";
  const rows: TeamEmailRow[] = [
    { label: "Order", value: order.order_number },
    { label: "Type", value: delivery ? "Delivery" : "Pickup" },
    { label: "Customer", value: order.customer_name?.trim() || "Guest" },
  ];
  if (order.customer_phone?.trim())
    rows.push({ label: "Phone", value: order.customer_phone.trim() });
  rows.push({
    label: delivery ? "Deliver" : "Ready for",
    value: order.requested_at
      ? formatDateTime(order.requested_at, timezone)
      : "As soon as possible",
  });
  if (delivery) {
    const address = [order.delivery_address, order.delivery_suburb, order.delivery_postcode]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(", ");
    if (address) rows.push({ label: "Address", value: address });
  }
  if (order.notes?.trim()) rows.push({ label: "Notes", value: order.notes.trim() });
  if (order.status === "cancelled") rows.push({ label: "Status", value: "Cancelled" });
  rows.push({
    label: "Payment",
    value: PAYMENT_LABELS[order.payment_status] ?? order.payment_status,
  });
  const totals: TeamEmailRow[] = [];
  if (order.delivery_fee_cents > 0) {
    totals.push(
      { label: "Subtotal", value: formatAud(order.subtotal_cents) },
      { label: "Delivery fee", value: formatAud(order.delivery_fee_cents) },
    );
  }
  totals.push({ label: "Total", value: formatAud(order.total_cents) });
  return {
    rows,
    items: items.map((item) => ({
      quantity: item.quantity,
      name: item.name,
      detail: [
        ...optionNames(item.options),
        ...(item.notes?.trim() ? [`Note: ${item.notes.trim()}`] : []),
      ].join(" · "),
      total: formatAud(item.line_total_cents),
    })),
    totals,
    isTest: order.source === "test",
  };
}

export type ReservationForEmail = {
  reservation_number: string;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  reservation_start: string;
  party_size: number;
  notes: string | null;
  custom_answer: string | null;
  status: string;
  source: string;
};
const RESERVATION_STATUS: Record<string, string> = {
  pending: "Waiting for your answer",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  rejected: "Rejected",
  arrived: "Arrived",
  completed: "Completed",
  no_show: "No-show",
  declined: "Declined",
};

export function reservationEmailDetails(
  booking: ReservationForEmail,
  timezone: string,
): TeamEmailDetails {
  const rows: TeamEmailRow[] = [
    { label: "Booking", value: booking.reservation_number },
    { label: "Guest", value: booking.customer_name?.trim() || "Guest" },
    { label: "When", value: formatDateTime(booking.reservation_start, timezone) },
    { label: "Guests", value: String(booking.party_size) },
  ];
  if (booking.customer_phone?.trim())
    rows.push({ label: "Phone", value: booking.customer_phone.trim() });
  if (booking.customer_email?.trim())
    rows.push({ label: "Email", value: booking.customer_email.trim() });
  if (booking.notes?.trim()) rows.push({ label: "Notes", value: booking.notes.trim() });
  if (booking.custom_answer?.trim())
    rows.push({ label: "Answer to your question", value: booking.custom_answer.trim() });
  rows.push({ label: "Status", value: RESERVATION_STATUS[booking.status] ?? booking.status });
  return { rows, items: [], totals: [], isTest: booking.source === "test" };
}

export function callbackEmailDetails(callback: {
  customer_name: string | null;
  customer_phone: string | null;
  reason: string | null;
}): TeamEmailDetails {
  const rows: TeamEmailRow[] = [
    { label: "Caller", value: callback.customer_name?.trim() || "Not given" },
  ];
  if (callback.customer_phone?.trim())
    rows.push({ label: "Phone", value: callback.customer_phone.trim() });
  if (callback.reason?.trim()) rows.push({ label: "Reason", value: callback.reason.trim() });
  return { rows, items: [], totals: [], isTest: false };
}

/** Where the button in the email opens: the restaurant's own page, or the admin area for the admin copy. */
export function teamEmailLink(
  audience: TeamEmailRecipient["audience"],
  link: string,
): { url: string; label: string } {
  if (audience === "admin")
    return { url: `${TEAM_EMAIL_ORIGIN}/platform`, label: "Open the admin area" };
  return {
    url: `${TEAM_EMAIL_ORIGIN}${link.startsWith("/") ? link : "/notifications"}`,
    label: "Open in 3onShift",
  };
}
