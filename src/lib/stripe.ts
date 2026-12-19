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

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!stripePromise) {
    getStripeEnvironment();
    stripePromise = loadStripe(clientToken as string);
  }
  return stripePromise;
}
