import { describe, expect, it } from "vitest";
import { buildGhlAgentSystemPrompt, buildGhlCurlSnippets } from "./ghl-curl";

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

describe("buildGhlAgentSystemPrompt", () => {
  it("builds web_chat prompt with tool rules and restaurant notes", () => {
    const prompt = buildGhlAgentSystemPrompt({
      restaurantName: "ABC Pizza",
      receptionistName: "Maya",
      channel: "web_chat",
      agentPrompt: "Recommend the Chicken Pizza for garlic lovers.",
    });

    expect(prompt).toContain("You are Maya, the AI receptionist for ABC Pizza.");
    expect(prompt).toContain("CHANNEL STYLE (WEB CHAT):");
    expect(prompt).toContain('"channel": "web_chat"');
    expect(prompt).toContain("get_restaurant_context");
    expect(prompt).toContain("check_availability");
    expect(prompt).toContain("create_order");
    expect(prompt).toContain("create_reservation");
    expect(prompt).toContain("request_callback");
    expect(prompt).toContain(
      "RESTAURANT TRAINING & MENU NOTES:\nRecommend the Chicken Pizza for garlic lovers.",
    );
  });

  it("omits restaurant notes section when blank and uses phone defaults", () => {
    const prompt = buildGhlAgentSystemPrompt({});
    expect(prompt).toContain("You are Ella, the AI receptionist for the restaurant.");
    expect(prompt).toContain("CHANNEL STYLE (PHONE VOICE CALL):");
    expect(prompt).toContain('"channel": "phone"');
    expect(prompt).not.toContain("RESTAURANT TRAINING & MENU NOTES:");
  });
});
