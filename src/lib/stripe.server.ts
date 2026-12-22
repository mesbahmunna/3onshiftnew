import Stripe from "stripe";
const getEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not configured`);
  return value;
};

export type StripeEnv = "sandbox" | "live";

export function getConnectionApiKey(env: StripeEnv): string {
  return env === "sandbox" ? getEnv("STRIPE_SANDBOX_API_KEY") : getEnv("STRIPE_LIVE_API_KEY");
}

/** Resolves the Stripe secret key from env vars first, then `public.platform_settings`. */
export async function resolveConnectionApiKey(env: StripeEnv): Promise<string> {
  const envKey = env === "sandbox" ? "STRIPE_SANDBOX_API_KEY" : "STRIPE_LIVE_API_KEY";
  const fromEnv = process.env[envKey]?.trim();
  if (fromEnv) return fromEnv;

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("platform_settings")
      .select("stripe_sandbox_api_key, stripe_live_api_key")
      .eq("id", true)
      .maybeSingle();
    const fromDb = (
      env === "sandbox" ? data?.stripe_sandbox_api_key : data?.stripe_live_api_key
    )?.trim();
    if (fromDb) return fromDb;
  } catch {
    // Fall through to explicit missing-env error below.
  }

  throw new Error(`${envKey} is not configured`);
}

// Direct Stripe API client using the environment's secret key.
export function createStripeClient(env: StripeEnv, apiKeyOverride?: string): Stripe {
  const secretKey = apiKeyOverride?.trim() || getConnectionApiKey(env);

  return new Stripe(secretKey, {
    // Pin the wire API version explicitly so request/response shapes (e.g.
    // period fields on subscription items, Checkout Session ui_mode enum)
    // don't silently change if a future SDK bump lands a new default or
    // if the installed `stripe` package resolves to a different major.
    apiVersion: "2026-03-25.dahlia",
  });
}

export async function resolveStripeClient(env: StripeEnv): Promise<Stripe> {
  const secretKey = await resolveConnectionApiKey(env);
  return createStripeClient(env, secretKey);
}

export function getStripeErrorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const stripeError = error as {
      message?: string;
      type?: string;
      code?: string;
      decline_code?: string;
      param?: string;
      requestId?: string;
      raw?: {
        message?: string;
        type?: string;
        code?: string;
        decline_code?: string;
        param?: string;
        requestId?: string;
      };
    };

    const message = stripeError.raw?.message ?? stripeError.message;
    if (message) {
      const details = [
        stripeError.raw?.type ?? stripeError.type,
        stripeError.raw?.code ?? stripeError.code,
        stripeError.raw?.decline_code ?? stripeError.decline_code,
        stripeError.raw?.param ?? stripeError.param,
        stripeError.raw?.requestId ?? stripeError.requestId,
      ].filter(Boolean);
      return details.length ? `${message} (${details.join(", ")})` : message;
    }
  }

  return "Stripe request failed";
}

export type VerifiedStripeEvent = {
  id: string;
  type: string;
  created: number;
  // Stripe webhook objects vary across event types; callers narrow specific fields dynamically.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: { object: any };
};

async function resolveWebhookSecret(env: StripeEnv): Promise<string> {
  const envKey =
    env === "sandbox" ? "PAYMENTS_SANDBOX_WEBHOOK_SECRET" : "PAYMENTS_LIVE_WEBHOOK_SECRET";
  const fromEnv = process.env[envKey]?.trim();
  if (fromEnv) return fromEnv;

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("platform_settings")
      .select("payments_sandbox_webhook_secret, payments_live_webhook_secret")
      .eq("id", true)
      .maybeSingle();
    const fromDb = (
      env === "sandbox" ? data?.payments_sandbox_webhook_secret : data?.payments_live_webhook_secret
    )?.trim();
    if (fromDb) return fromDb;
  } catch {
    // Fall through to explicit error below.
  }

  throw new Error(`${envKey} is not configured`);
}

// Verifies the Stripe signature (HMAC-SHA256 over "timestamp.body") with the
// environment's managed signing secret. No Stripe SDK call, so no gateway needed.
export async function verifyWebhook(req: Request, env: StripeEnv): Promise<VerifiedStripeEvent> {
  const signature = req.headers.get("stripe-signature");
  const body = await req.text();
  const secret = await resolveWebhookSecret(env);

  if (!signature || !body) {
    throw new Error("Missing signature or body");
  }

  // Collect all v1 values (several are sent during secret rotation).
  let timestamp: string | undefined;
  const v1Signatures: string[] = [];
  for (const part of signature.split(",")) {
    const [key, value] = part.split("=", 2);
    if (key === "t") timestamp = value;
    if (key === "v1" && value) v1Signatures.push(value);
  }

  if (!timestamp || v1Signatures.length === 0) {
    throw new Error("Invalid signature format");
  }

  // 5 minute tolerance.
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!(age <= 300)) {
    throw new Error("Webhook timestamp too old");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${body}`),
  );
  const expected = Buffer.from(new Uint8Array(signed)).toString("hex");

  if (!v1Signatures.includes(expected)) {
    throw new Error("Invalid webhook signature");
  }

  return JSON.parse(body);
}
