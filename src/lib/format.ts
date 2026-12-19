export function formatAud(cents: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(cents / 100);
}

export function formatDateTime(value: string | null | undefined, timezone = "Australia/Melbourne") {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat("en-AU", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(new Date(value));
}

export function formatDate(value: string | null | undefined, timezone = "Australia/Melbourne") {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat("en-AU", { dateStyle: "full", timeZone: timezone }).format(new Date(value));
}

export const AUSTRALIAN_STATES = ["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"] as const;

export const STATE_TIMEZONES: Record<string, string> = {
  ACT: "Australia/Sydney",
  NSW: "Australia/Sydney",
  NT: "Australia/Darwin",
  QLD: "Australia/Brisbane",
  SA: "Australia/Adelaide",
  TAS: "Australia/Hobart",
  VIC: "Australia/Melbourne",
  WA: "Australia/Perth",
};

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** Money in any currency Stripe reports, from its smallest unit. Callers pass two-decimal currencies. */
export function formatMoney(cents: number, currency: string) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
}
