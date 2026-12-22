// Rules for the payment link a customer receives with their order text. Pure, shared by sending, the pay page and tests.
export type OrderPaymentStatus = "unpaid" | "link_sent" | "paid" | "refunded";

/** How long a payment link can be opened after the order is placed. Stripe keeps a payment page open for 24 hours at most. */
export const PAYMENT_LINK_HOURS = 12;
/** Stripe refuses card payments below this amount. */
export const MIN_PAYABLE_CENTS = 50;

function resolveOrigin(envKey: string, viteKey: string, fallback: string): string {
  const viteVal =
    typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env[viteKey] as string | undefined)
      : undefined;
  const serverVal =
    typeof process !== "undefined" && process.env
      ? process.env[envKey] ||
        (process.env["VERCEL_PROJECT_PRODUCTION_URL"]
          ? `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`
          : undefined) ||
        (process.env["VERCEL_URL"] ? `https://${process.env["VERCEL_URL"]}` : undefined)
      : undefined;
  const raw = (viteVal || serverVal || fallback).trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

/** Where the link opens: sandbox links open the staging/preview URL, live links the published site, so the page matches the Stripe keys. */
export const PAYMENT_LINK_ORIGINS = {
  sandbox: resolveOrigin(
    "SANDBOX_APP_URL",
    "VITE_SANDBOX_APP_URL",
    "https://3onshiftnew.vercel.app",
  ),
  live: resolveOrigin("APP_URL", "VITE_APP_URL", "https://3onshiftnew.vercel.app"),
} as const;

/** Who covers Stripe's card fee on a paid order. */
// The owner chose 3onShift (Dec 2026): the restaurant receives the full order total.
export const CARD_FEE_PAID_BY: "restaurant" | "dineline" = "dineline";

/** Stripe's standard Australian card fee (1.7% + 30c), kept back from the restaurant's share when the restaurant covers it. */
export function cardFeeCents(
  amountCents: number,
  paidBy: "restaurant" | "dineline" = CARD_FEE_PAID_BY,
): number {
  if (paidBy === "dineline") return 0;
  return Math.min(amountCents, Math.round(amountCents * 0.017) + 30);
}

export const PAYMENT_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export function paymentLinkUrl(env: "sandbox" | "live", token: string): string {
  return `${PAYMENT_LINK_ORIGINS[env]}/pay/${token}`;
}

export type PaymentBadge = {
  label: "Paid online" | "Payment link sent" | "Link expired" | "Refunded" | "Unpaid";
  tone: "paid" | "waiting" | "unpaid";
};

/** What the team sees beside an order. A link that ran out without payment reads as expired, never as paid. */
export function paymentBadge(
  order: { payment_status: string; payment_link_expires_at: string | null },
  now: Date = new Date(),
): PaymentBadge {
  if (order.payment_status === "paid") return { label: "Paid online", tone: "paid" };
  if (order.payment_status === "refunded") return { label: "Refunded", tone: "unpaid" };
  if (order.payment_status === "link_sent") {
    const expired =
      order.payment_link_expires_at !== null &&
      new Date(order.payment_link_expires_at).getTime() <= now.getTime();
    return expired
      ? { label: "Link expired", tone: "unpaid" }
      : { label: "Payment link sent", tone: "waiting" };
  }
  return { label: "Unpaid", tone: "unpaid" };
}

export type PayPageState = "open" | "paid" | "refunded" | "expired" | "cancelled";

/** Whether the customer may still pay: never for a cancelled order, a paid one or a link past its time. */
export function payPageState(
  input: { paymentStatus: string; orderStatus: string; expiresAt: string },
  now: Date = new Date(),
): PayPageState {
  if (input.paymentStatus === "paid") return "paid";
  if (input.paymentStatus === "refunded") return "refunded";
  if (input.orderStatus === "cancelled") return "cancelled";
  if (new Date(input.expiresAt).getTime() <= now.getTime()) return "expired";
  return "open";
}

/** Stripe says the money is in (or nothing was owed): only then is an order marked paid. */
export function sessionIsPaid(session: {
  status?: string | null;
  payment_status?: string | null;
}): boolean {
  return (
    session.status === "complete" &&
    (session.payment_status === "paid" || session.payment_status === "no_payment_required")
  );
}
