import { describe, expect, it } from "vitest";
import { usesLivePhoneSpeech } from "./call-quality";
import { isOpenAiPhoneReady, isValidOpenAiWebhook, mcpToolList, openAiAcceptBody, openAiSipUri, phoneCallTokenSecret, tokenFromSipHeaders } from "./openai-phone";
import { buildSipDialUri, signPhoneBridgeToken, verifyPhoneBridgeToken } from "./phone-sip.server";

const full = { OPENAI_API_KEY: "k", OPENAI_WEBHOOK_SECRET: "whsec_c2VjcmV0LWtleS1mb3ItdGVzdHM=", OPENAI_PROJECT_ID: "proj_abc123" };

async function sign(secret: string, id: string, timestamp: string, body: string) {
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`));
  return `v1,${btoa(String.fromCharCode(...new Uint8Array(sig)))}`;
}

describe("direct OpenAI phone connection", () => {
  it("is ready only with the key, the webhook secret and a project ID, and never switches a restaurant by itself", () => {
    expect(isOpenAiPhoneReady(full)).toBe(true);
    for (const missing of Object.keys(full)) expect(isOpenAiPhoneReady({ ...full, [missing]: "" })).toBe(false);
    expect(isOpenAiPhoneReady({ ...full, OPENAI_PROJECT_ID: "abc" })).toBe(false);
    for (const quality of ["premium", "economy", null]) expect(usesLivePhoneSpeech(quality, isOpenAiPhoneReady(full))).toBe(false);
    expect(usesLivePhoneSpeech("live", isOpenAiPhoneReady(full))).toBe(true);
  });

  it("dials OpenAI with encrypted signalling and audio and carries a pass only this app can sign", async () => {
    const secret = phoneCallTokenSecret(full);
    const token = await signPhoneBridgeToken({ callId: "c1", restaurantId: "r1", callSid: "CA1" }, 60_000, secret);
    const uri = buildSipDialUri(openAiSipUri("proj_abc123"), token);
    expect(uri.startsWith("sip:proj_abc123@sip.api.openai.com;transport=tls;secure=true?X-3onShift-Token=")).toBe(true);
    const fromHeaders = tokenFromSipHeaders([{ name: "From", value: "sip:+61400000000@x" }, { name: "x-3onshift-token", value: token }]);
    expect(await verifyPhoneBridgeToken(fromHeaders, secret)).toMatchObject({ callId: "c1", restaurantId: "r1" });
    expect(await verifyPhoneBridgeToken(fromHeaders, "phone-call-pass:other")).toBeNull();
    expect(tokenFromSipHeaders([{ name: "From", value: "x" }])).toBeNull();
    expect(tokenFromSipHeaders(null)).toBeNull();
  });

  it("accepts only a correctly signed, recent incoming-call notice", async () => {
    const now = 1_800_000_000_000;
    const ts = String(now / 1000);
    const body = '{"type":"live.transport.incoming"}';
    const signature = await sign(full.OPENAI_WEBHOOK_SECRET, "wh_1", ts, body);
    const headers = { id: "wh_1", timestamp: ts, signature };
    expect(await isValidOpenAiWebhook(full.OPENAI_WEBHOOK_SECRET, headers, body, now)).toBe(true);
    expect(await isValidOpenAiWebhook(full.OPENAI_WEBHOOK_SECRET, headers, body + " ", now)).toBe(false);
    expect(await isValidOpenAiWebhook(full.OPENAI_WEBHOOK_SECRET, headers, body, now + 301_000)).toBe(false);
    expect(await isValidOpenAiWebhook("whsec_b3RoZXI=", headers, body, now)).toBe(false);
    expect(await isValidOpenAiWebhook(full.OPENAI_WEBHOOK_SECRET, { ...headers, signature: null }, body, now)).toBe(false);
  });

  it("accepts the call with GPT Live speech, the mini answering model and only the app's own tools", () => {
    const { session } = openAiAcceptBody({ liveInstructions: "live", backendInstructions: "backend", voice: "marin", backendModel: "openai/gpt-5.4-mini", toolsUrl: "https://3onshift.com/api/public/phone/tools", token: "t" });
    expect(session.model).toBe("gpt-live-1.1");
    expect(session.delegation.responses.model).toBe("gpt-5.4-mini");
    expect(session.delegation.responses.tools).toEqual([expect.objectContaining({ type: "mcp", server_url: "https://3onshift.com/api/public/phone/tools", authorization: "t", require_approval: "never" })]);
    expect(mcpToolList([{ name: "a", description: "d", parameters: { type: "object" } }])).toEqual([{ name: "a", description: "d", inputSchema: { type: "object" } }]);
  });
});
