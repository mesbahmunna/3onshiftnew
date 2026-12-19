// Pure rules for restaurant payout setup, shared by the server and the settings screen.

export type PaymentsEnv = "sandbox" | "live";

/** Test or live comes from the payments token prefix; a missing token never means live. */
export function paymentsEnvFromToken(token: string | undefined): PaymentsEnv | null {
  if (token?.startsWith("pk_test_")) return "sandbox";
  if (token?.startsWith("pk_live_")) return "live";
  return null;
}

export type PayoutFacts = {
  detailsSubmitted: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  requirementsDue: string[];
};

export type PayoutState = "not_started" | "incomplete" | "action_needed" | "in_review" | "ready";

/**
 * "ready" means the provider has verified the restaurant and can pay its bank account.
 * It never means guest payments are switched on.
 */
export function payoutState(account: PayoutFacts | null): PayoutState {
  if (!account) return "not_started";
  if (!account.detailsSubmitted) return "incomplete";
  if (account.requirementsDue.length > 0) return "action_needed";
  if (account.chargesEnabled && account.payoutsEnabled) return "ready";
  return "in_review";
}

/** The platform's own Stripe account has not been enabled for connected restaurant accounts. */
export function isConnectNotEnabled(message: string): boolean {
  return /signed up for Connect/i.test(message);
}

/** Only send the owner back to an https page of this app (or the local preview). */
export function safeReturnOrigin(origin: string | null | undefined, fallback: string): string {
  if (!origin) return fallback;
  try {
    const url = new URL(origin);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol === "https:" || (local && url.protocol === "http:")) return url.origin;
  } catch {
    // fall through
  }
  return fallback;
}
