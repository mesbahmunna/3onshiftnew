// Pure rules for the direct phone connection: Twilio hands the call to OpenAI, which speaks with GPT Live
// and reaches the restaurant's actions through the app's tools address. No audio passes through the app.

export const OPENAI_SIP_HOST = "sip.api.openai.com";
export const PHONE_TOKEN_HEADER = "X-3onShift-Token";
export const OPENAI_LIVE_PHONE_MODEL = "gpt-live-1.1";

/** Delivery guidance for the direct phone trial only; restaurant facts and action rules stay unchanged. */
export const OPENAI_PHONE_VOICE_STYLE = `Voice delivery: When speaking English, use a warm, friendly, natural Australian accent and everyday Australian English. Sound like a relaxed local restaurant receptionist, not a narrator or robot. Speak at a comfortable, unhurried pace with short sentences, natural pauses and gentle variation in tone. Keep a light smile in your voice without becoming overly cheerful or familiar. Avoid slang, filler, theatrical emphasis and repeated pleasantries. Pronounce names, dates, times, prices and phone numbers clearly and naturally. Listen without interrupting, and follow the caller's language rather than forcing an Australian accent.`;

/** A connected call is limited to two hours by the provider; the call's pass lasts as long. */
export const PHONE_CALL_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

type Env = Record<string, string | undefined>;

/** All three values must exist before any call is sent to OpenAI; a partly set-up account switches nothing. */
export function isOpenAiPhoneReady(env: Env): boolean {
  return Boolean(
    env["OPENAI_API_KEY"]?.trim() &&
      env["OPENAI_WEBHOOK_SECRET"]?.trim() &&
      /^proj_[A-Za-z0-9_-]+$/.test(env["OPENAI_PROJECT_ID"]?.trim() ?? ""),
  );
}

/** Signs the per-call pass with a key kept apart from the webhook check itself. */
export function phoneCallTokenSecret(env: Env): string {
  return `phone-call-pass:${env["OPENAI_WEBHOOK_SECRET"]?.trim() ?? ""}`;
}

/** Encrypted signalling and encrypted audio are both required by the provider. */
export function openAiSipUri(projectId: string): string {
  return `sip:${projectId.trim()}@${OPENAI_SIP_HOST};transport=tls;secure=true`;
}

export type SipHeader = { name?: unknown; value?: unknown };

/** Reads the app's signed call pass from the call's headers; the pass proves itself, the other headers are never trusted. */
export function tokenFromSipHeaders(headers: unknown): string | null {
  if (!Array.isArray(headers)) return null;
  for (const header of headers as SipHeader[]) {
    if (typeof header?.name === "string" && header.name.toLowerCase() === PHONE_TOKEN_HEADER.toLowerCase())
      return typeof header.value === "string" && header.value.trim() ? header.value.trim() : null;
  }
  return null;
}

function bytesFromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** Standard Webhooks check: HMAC-SHA256 over "id.timestamp.body", five-minute tolerance. */
export async function isValidOpenAiWebhook(
  secret: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  body: string,
  nowMs = Date.now(),
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || Math.abs(nowMs / 1000 - seconds) > 300) return false;
  try {
    const keyBytes = bytesFromBase64(secret.replace(/^whsec_/, ""));
    const key = await crypto.subtle.importKey("raw", keyBytes.buffer as ArrayBuffer, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const content = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
    for (const part of signature.split(" ")) {
      const [version, value] = part.split(",");
      if (version !== "v1" || !value) continue;
      const candidate = bytesFromBase64(value);
      if (await crypto.subtle.verify("HMAC", key, candidate.buffer as ArrayBuffer, content)) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export type FunctionTool = { name: string; description: string; parameters: unknown };

/** The restaurant actions as the tool list an outside caller sees. */
export function mcpToolList(tools: readonly FunctionTool[]) {
  return tools.map((tool) => ({ name: tool.name, description: tool.description, inputSchema: tool.parameters }));
}

export type AcceptInput = {
  liveInstructions: string;
  backendInstructions: string;
  voice: string;
  backendModel: string;
  toolsUrl: string;
  token: string;
};

/** The session a call is accepted with: GPT Live speaks, the chosen answering model works through the app's tools only. */
export function openAiAcceptBody(input: AcceptInput) {
  return {
    session: {
      type: "live",
      model: OPENAI_LIVE_PHONE_MODEL,
      instructions: input.liveInstructions,
      audio: { output: { voice: input.voice } },
      delegation: {
        type: "responses",
        responses: {
          model: input.backendModel.replace(/^openai\//, ""),
          instructions: input.backendInstructions,
          tool_choice: "auto",
          tools: [
            {
              type: "mcp",
              server_label: "restaurant",
              server_description: "Menu checks, orders, table bookings and staff callbacks for this restaurant.",
              server_url: input.toolsUrl,
              authorization: input.token,
              require_approval: "never",
            },
          ],
        },
      },
    },
  };
}
