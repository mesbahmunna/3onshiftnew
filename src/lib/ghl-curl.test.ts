import { describe, expect, it } from "vitest";
import { buildGhlCurlSnippets } from "./ghl-curl";

describe("buildGhlCurlSnippets", () => {
  it("builds all 6 snippets with the supplied origin, API key, channel, and sample dish", () => {
    const snippets = buildGhlCurlSnippets({
      origin: "https://3onshiftnew.vercel.app/",
      apiKey: "ghl_secret_123",
      channel: "web_call",
      sampleDishName: "Chicken Pizza",
    });

    expect(snippets).toHaveLength(6);
    expect(snippets[0]!.curl).toContain("https://3onshiftnew.vercel.app/api/public/ghl/context");
    expect(snippets[0]!.curl).toContain("Authorization: Bearer ghl_secret_123");
    expect(snippets[2]!.curl).toContain('"channel": "web_call"');
    expect(snippets[2]!.curl).toContain("<AI_COLLECTED_STRING>");
    expect(snippets[2]!.curl).toContain("<AI_COLLECTED_NUMBER>");
    expect(snippets[2]!.sampleJson).toContain('"item_name": "Chicken Pizza"');
    expect(snippets[2]!.triggerCondition).toContain("ONLY after reading back");
    expect(snippets[2]!.parameters.some((p) => p.name === "items[].option_names")).toBe(true);
    expect(snippets[5]!.placement).toBe("workflow_webhook");
  });

  it("falls back to placeholder token and phone channel when omitted", () => {
    const snippets = buildGhlCurlSnippets({ origin: "https://example.com" });
    expect(snippets[0]!.curl).toContain("Bearer YOUR_GHL_API_KEY");
    expect(snippets[2]!.curl).toContain('"channel": "phone"');
    expect(snippets[2]!.sampleJson).toContain('"item_name": "Exact Dish Name"');
  });
});
