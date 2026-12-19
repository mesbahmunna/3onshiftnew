import type { Database } from "@/integrations/supabase/types";

type Restaurant = Database["public"]["Tables"]["restaurants"]["Row"];
type GhlRow = Database["public"]["Tables"]["restaurant_ghl_integrations"]["Row"];

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function generateGhlApiKey(): { rawKey: string; prefix: string } {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const rawKey = `ghl_${toBase64Url(bytes)}`;
  return { rawKey, prefix: `${rawKey.slice(0, 10)}...${rawKey.slice(-4)}` };
}

export function generateGhlWebhookSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return `ghlsec_${toBase64Url(bytes)}`;
}

export async function hashGhlToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function extractGhlBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth) {
    const match = /^Bearer\s+([^\s]+)$/i.exec(auth.trim());
    if (match?.[1]) return match[1].trim();
  }
  const header = request.headers.get("x-ghl-api-key")?.trim();
  return header || null;
}

export type AuthenticatedGhlContext = {
  restaurant: Restaurant;
  integration: GhlRow;
};

/**
 * Verifies a GHL per-restaurant bearer key and returns the owning restaurant.
 * Never trusts a caller-supplied restaurant_id or slug across tenants.
 */
export async function authenticateGhlRequest(
  request: Request,
): Promise<{ ok: true; context: AuthenticatedGhlContext } | { ok: false; response: Response }> {
  const token = extractGhlBearerToken(request);
  if (!token || !token.startsWith("ghl_")) {
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: "Missing or invalid GHL API key" },
        { status: 401 },
      ),
    };
  }

  const keyHash = await hashGhlToken(token);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: integration, error } = await supabaseAdmin
    .from("restaurant_ghl_integrations")
    .select("*")
    .eq("api_key_hash", keyHash)
    .maybeSingle();

  if (error || !integration) {
    return {
      ok: false,
      response: Response.json({ ok: false, error: "Invalid GHL API key" }, { status: 401 }),
    };
  }
  if (!integration.enabled) {
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: "GHL integration is currently disabled for this restaurant" },
        { status: 403 },
      ),
    };
  }

  const { data: restaurant, error: restError } = await supabaseAdmin
    .from("restaurants")
    .select("*")
    .eq("id", integration.restaurant_id)
    .maybeSingle();

  if (restError || !restaurant) {
    return {
      ok: false,
      response: Response.json({ ok: false, error: "Restaurant not found" }, { status: 404 }),
    };
  }

  // Record last inbound heartbeat without blocking the live voice call.
  void supabaseAdmin
    .from("restaurant_ghl_integrations")
    .update({ last_inbound_at: new Date().toISOString() })
    .eq("restaurant_id", restaurant.id)
    .then(
      () => undefined,
      () => undefined,
    );

  return { ok: true, context: { restaurant, integration } };
}
