import { describe, expect, it } from "vitest";
import { buildGhlAgentSystemPrompt, buildGhlCurlSnippets, pickSampleGhlDish } from "./ghl-curl";

describe("buildGhlCurlSnippets", () => {
  it("builds all 6 snippets with the supplied origin, API key, channel, and sample dish", () => {
    const snippets = buildGhlCurlSnippets({
      origin: "https://3onshiftnew.vercel.app/",
      apiKey: "ghl_secret_123",
      channel: "web_call",
      sampleDishName: "Chicken Pizza",
      sampleOptionNames: "Large",
    });

    expect(snippets).toHaveLength(6);
    expect(snippets[0]!.curl).toContain("https://3onshiftnew.vercel.app/api/public/ghl/context");
    expect(snippets[0]!.curl).toContain("Authorization: Bearer ghl_secret_123");
    expect(snippets[2]!.curl).toContain('"channel": "web_call"');
    expect(snippets[2]!.curl).toContain("<AI_COLLECTED_STRING>");
    expect(snippets[2]!.curl).toContain("<AI_COLLECTED_NUMBER>");
    expect(snippets[2]!.sampleJson).toContain('"item_name": "Chicken Pizza"');
    expect(snippets[2]!.sampleJson).toContain('"option_names": "Large"');
    expect(snippets[2]!.triggerCondition).toContain("ONLY after reading back");
    expect(snippets[2]!.parameters.some((p) => p.name === "items[].option_names")).toBe(true);
    expect(snippets[5]!.placement).toBe("workflow_webhook");
    expect(snippets[5]!.curl).toContain('"recording_url": "{{voice_ai.recording_url}}"');
  });

  it("uses contact.id and post_chat_log for web_chat channel", () => {
    const snippets = buildGhlCurlSnippets({
      origin: "https://3onshiftnew.vercel.app",
      apiKey: "ghl_secret_123",
      channel: "web_chat",
    });
    expect(snippets[2]!.curl).toContain('"call_id": "{{contact.id}}"');
    expect(snippets[5]!.actionName).toBe("post_chat_log");
    expect(snippets[5]!.curl).toContain('"channel": "web_chat"');
  });

  it("falls back to placeholder token and phone channel when omitted", () => {
    const snippets = buildGhlCurlSnippets({ origin: "https://example.com" });
    expect(snippets[0]!.curl).toContain("Bearer YOUR_GHL_API_KEY");
    expect(snippets[2]!.curl).toContain('"channel": "phone"');
    expect(snippets[2]!.sampleJson).toContain('"item_name": "Exact Dish Name"');
  });
});

describe("pickSampleGhlDish", () => {
  it("prefers a dish without required option groups", () => {
    const picked = pickSampleGhlDish(
      [
        { id: "p1", name: "Chicken Pizza" },
        { id: "p2", name: "Cheese Pasta" },
      ],
      [{ id: "g1", menu_item_id: "p1", required: true, minimum_choices: 1 }],
      [{ option_group_id: "g1", name: "Large", available: true }],
    );
    expect(picked).toEqual({ dishName: "Cheese Pasta", optionNames: "" });
  });

  it("includes required option names when every dish requires choices", () => {
    const picked = pickSampleGhlDish(
      [{ id: "p1", name: "Chicken Pizza" }],
      [{ id: "g1", menu_item_id: "p1", required: true, minimum_choices: 1 }],
      [{ option_group_id: "g1", name: "Large", available: true }],
    );
    expect(picked).toEqual({ dishName: "Chicken Pizza", optionNames: "Large" });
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
