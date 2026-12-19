// The text a customer receives after an order is confirmed. Pure rules, shared by sending and tests.
export const ORDER_TEXT_MAX_LENGTH = 600;
export const ORDER_TEXT_DAILY_LIMIT = 200;

export type OrderTextInput = {
  restaurantName: string;
  restaurantPhone: string;
  orderNumber: string;
  customerName: string;
  orderType: "pickup" | "delivery";
  totalCents: number;
  requestedAt: string | null;
  timezone: string;
  readyMinutes: number;
  items: { name: string; quantity: number; options: string[] }[];
  /** Present only when the restaurant can take online payments for this order. */
  paymentUrl?: string;
};

/** Texts go only to Australian mobiles (+614…), in international form. */
export function toAuMobile(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, "");
  const national = /^\+61\d+$/.test(digits) ? digits.slice(3).replace(/^0/, "") : /^0\d+$/.test(digits) ? digits.slice(1) : null;
  return national && /^4\d{8}$/.test(national) ? `+61${national}` : null;
}

function money(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

function whenLine(input: OrderTextInput) {
  const kind = input.orderType === "delivery" ? "Delivery" : "Pickup";
  if (!input.requestedAt) return `${kind} in about ${input.readyMinutes} min`;
  const time = new Intl.DateTimeFormat("en-AU", { timeZone: input.timezone, weekday: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(input.requestedAt));
  return `${kind}: ${time}`;
}

/** The short text sent once Stripe confirms the online payment for an order. */
export function buildPaymentConfirmationText(input: { restaurantName: string; restaurantPhone: string; orderNumber: string; customerName: string; orderType: "pickup" | "delivery"; amountCents: number }): string {
  const first = input.customerName.trim().split(/\s+/)[0];
  return [
    `${input.restaurantName}: payment received${first ? `, thanks ${first}` : ""}.`,
    `${money(input.amountCents)} paid online for order ${input.orderNumber}. Nothing more to pay on ${input.orderType === "delivery" ? "delivery" : "pickup"}.`,
    input.restaurantPhone ? `Questions? Call ${input.restaurantPhone}` : "",
  ].filter(Boolean).join("\n");
}

export function buildOrderConfirmationText(input: OrderTextInput): string {
  const first = input.customerName.trim().split(/\s+/)[0];
  const head = `${input.restaurantName}: thanks${first ? ` ${first}` : ""}, order ${input.orderNumber} is confirmed.`;
  const place = input.orderType === "delivery" ? "delivery" : "pickup";
  const total = input.paymentUrl
    ? [`Total ${money(input.totalCents)}`, `Pay online to confirm: ${input.paymentUrl}`]
    : [`Total ${money(input.totalCents)} (pay on ${place})`];
  const tail = [...total, whenLine(input), input.restaurantPhone ? `Questions? Call ${input.restaurantPhone}` : ""].filter(Boolean);
  const lines = input.items.map((item) => `${item.quantity}x ${item.name}${item.options.length ? ` (${item.options.join(", ")})` : ""}`);
  const build = (shown: string[], hidden: number) => [head, ...shown, ...(hidden > 0 ? [`+ ${hidden} more item${hidden === 1 ? "" : "s"}`] : []), ...tail].join("\n");
  // Long orders are shortened to the first items plus a count, so the text stays readable.
  for (let count = lines.length; count >= 0; count--) {
    const text = build(lines.slice(0, count), lines.length - count);
    if (text.length <= ORDER_TEXT_MAX_LENGTH || count === 0) return text;
  }
  return build([], lines.length);
}
