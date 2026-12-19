export type GhlOutboundEventType =
  | "order.created"
  | "order.status_changed"
  | "order.paid"
  | "order.refunded"
  | "reservation.created"
  | "reservation.status_changed"
  | "ghl.test";

export function isValidGhlWebhookUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function signGhlWebhookPayload(
  secret: string,
  timestampSeconds: number,
  body: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestampSeconds}.${body}`),
  );
  const hex = Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
  return `t=${timestampSeconds},v1=${hex}`;
}

/**
 * Sends a signed JSON webhook to the restaurant's GHL sub-account workflow URL.
 * Never throws so primary orders, bookings, or Stripe webhooks are never disrupted.
 */
export async function emitGhlEvent(
  restaurantId: string,
  event: GhlOutboundEventType,
  data: Record<string, unknown>,
): Promise<{ delivered: boolean; skipped?: boolean; error?: string }> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cfg } = await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .select("enabled, outbound_webhook_url, outbound_webhook_secret")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!cfg || !cfg.enabled || !isValidGhlWebhookUrl(cfg.outbound_webhook_url)) {
      return { delivered: false, skipped: true };
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({
      event,
      restaurant_id: restaurantId,
      occurred_at: new Date().toISOString(),
      data,
    });
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-3onShift-Event": event,
    };
    if (cfg.outbound_webhook_secret.trim()) {
      headers["X-3onShift-Signature"] = await signGhlWebhookPayload(
        cfg.outbound_webhook_secret.trim(),
        timestamp,
        body,
      );
    }

    const response = await fetch(cfg.outbound_webhook_url.trim(), {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      const errText = `HTTP ${response.status}: ${(await response.text().catch(() => "")).slice(0, 200)}`;
      await supabaseAdmin
        .from("restaurant_ghl_integrations")
        .update({ last_outbound_at: new Date().toISOString(), last_outbound_error: errText })
        .eq("restaurant_id", restaurantId);
      return { delivered: false, error: errText };
    }

    await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .update({ last_outbound_at: new Date().toISOString(), last_outbound_error: null })
      .eq("restaurant_id", restaurantId);
    return { delivered: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook delivery failed";
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin
        .from("restaurant_ghl_integrations")
        .update({
          last_outbound_at: new Date().toISOString(),
          last_outbound_error: message.slice(0, 300),
        })
        .eq("restaurant_id", restaurantId);
    } catch {
      // Ignore secondary logging error
    }
    console.error("GHL outbound webhook failed:", event, message);
    return { delivered: false, error: message };
  }
}
