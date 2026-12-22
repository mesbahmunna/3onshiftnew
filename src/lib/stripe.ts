import { loadStripe, type Stripe } from "@stripe/stripe-js";

type StripeEnv = "sandbox" | "live";

const clientToken: string | undefined = import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"];

// The environment comes from the token prefix. A missing or unknown token is never treated as live.
export function paymentsEnvironmentOrNull(): StripeEnv | null {
  if (clientToken?.startsWith("pk_test_")) return "sandbox";
  if (clientToken?.startsWith("pk_live_")) return "live";
  return null;
}

export function getStripeEnvironment(): StripeEnv {
  const env = paymentsEnvironmentOrNull();
  if (!env) {
    throw new Error("Payments are not set up for this version of 3onShift yet.");
  }
  return env;
}

const stripePromises = new Map<string, Promise<Stripe | null>>();

export function getStripe(stripeAccount?: string | null): Promise<Stripe | null> {
  const key = stripeAccount || "platform";
  let cached = stripePromises.get(key);
  if (!cached) {
    getStripeEnvironment();
    cached = loadStripe(clientToken as string, stripeAccount ? { stripeAccount } : undefined);
    stripePromises.set(key, cached);
  }
  return cached;
}
