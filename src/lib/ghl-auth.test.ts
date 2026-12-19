import { describe, expect, it } from "vitest";
import {
  extractGhlBearerToken,
  generateGhlApiKey,
  hashGhlToken,
} from "./ghl-auth.server";
import { isValidGhlWebhookUrl, signGhlWebhookPayload } from "./ghl-outbound.server";

describe("GHL auth and webhook helpers", () => {
  it("generates prefixed API keys and consistent SHA-256 hashes", async () => {
    const { rawKey, prefix } = generateGhlApiKey();
    expect(rawKey.startsWith("ghl_")).toBe(true);
    expect(prefix).toContain("...");
    const h1 = await hashGhlToken(rawKey);
    const h2 = await hashGhlToken(rawKey);
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });

  it("extracts bearer or x-ghl-api-key header tokens", () => {
    const req1 = new Request("https://example.com", {
      headers: { Authorization: "Bearer ghl_abc123" },
    });
    const req2 = new Request("https://example.com", {
      headers: { "x-ghl-api-key": "ghl_xyz789" },
    });
    expect(extractGhlBearerToken(req1)).toBe("ghl_abc123");
    expect(extractGhlBearerToken(req2)).toBe("ghl_xyz789");
  });

  it("validates HTTPS webhook URLs and produces HMAC signatures", async () => {
    expect(isValidGhlWebhookUrl("https://services.leadconnectorhq.com/hooks/123")).toBe(true);
    expect(isValidGhlWebhookUrl("http://insecure.example.com")).toBe(false);
    expect(isValidGhlWebhookUrl("")).toBe(false);

    const sig = await signGhlWebhookPayload("ghlsec_test", 1700000000, '{"ok":true}');
    expect(sig).toMatch(/^t=1700000000,v1=[0-9a-f]{64}$/);
  });
});
