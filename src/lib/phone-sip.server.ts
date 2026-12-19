// Server-only signing and URI helpers for routing Twilio SIP calls into GPT Live 1.1.

export type PhoneBridgeTokenPayload = {
  callId: string;
  restaurantId: string;
  callSid: string;
  exp: number;
};

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** True when both SIP bridge URI and HMAC secret are configured in server secrets. */
export function isSipPhoneModeReady(): boolean {
  return Boolean(
    process.env["PHONE_SIP_BRIDGE_URI"]?.trim() &&
      process.env["PHONE_SIP_BRIDGE_SECRET"]?.trim(),
  );
}

/** Signs a short-lived token (default 15 min) passed via SIP X-header to authenticate the bridge WebSocket. */
export async function signPhoneBridgeToken(
  input: Omit<PhoneBridgeTokenPayload, "exp">,
  ttlMs = 15 * 60 * 1000,
  secret = process.env["PHONE_SIP_BRIDGE_SECRET"]?.trim() ?? "",
): Promise<string> {
  if (!secret || secret.length < 16) {
    throw new Error("PHONE_SIP_BRIDGE_SECRET must be at least 16 characters");
  }
  const payload: PhoneBridgeTokenPayload = { ...input, exp: Date.now() + ttlMs };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

/** Verifies the bridge token signature and expiry; returns null if invalid or expired. */
export async function verifyPhoneBridgeToken(
  token: string | null | undefined,
  secret = process.env["PHONE_SIP_BRIDGE_SECRET"]?.trim() ?? "",
): Promise<PhoneBridgeTokenPayload | null> {
  if (!token || !secret || secret.length < 16) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;
  try {
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(sigB64);
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer.slice(sigBytes.byteOffset, sigBytes.byteOffset + sigBytes.byteLength) as ArrayBuffer,
      new TextEncoder().encode(payloadB64),
    );
    if (!ok) return null;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as Partial<PhoneBridgeTokenPayload>;
    if (
      !parsed.callId ||
      !parsed.restaurantId ||
      !parsed.callSid ||
      !parsed.exp ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return {
      callId: parsed.callId,
      restaurantId: parsed.restaurantId,
      callSid: parsed.callSid,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

/** Appends `X-3onShift-Token=<token>` onto a Twilio `<Sip>` target URI cleanly. */
export function buildSipDialUri(baseSipUri: string, bridgeToken: string): string {
  const clean = baseSipUri.trim();
  const sep = clean.includes("?") ? "&" : "?";
  return `${clean}${sep}X-3onShift-Token=${encodeURIComponent(bridgeToken)}`;
}
