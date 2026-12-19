import { describe, expect, it } from "vitest";
import { AGENT_PROMPT_MAX_LENGTH, assistantGuidanceBlock, ownerAgentPromptBlock } from "./agent-prompt";
import { backendInstructions, conversationInstructions, type LiveConfig } from "./live-relay.server";
import { phoneInstructions } from "./phone-relay.server";
import { chatInstructions } from "./widget.server";
import type { ReceptionistData } from "./receptionist-data.server";

describe("owner prompt for the assistant", () => {
  it("adds nothing when the owner has written no prompt", () => {
    expect(ownerAgentPromptBlock("")).toBe("");
    expect(ownerAgentPromptBlock("   ")).toBe("");
    expect(ownerAgentPromptBlock(null)).toBe("");
  });

  it("includes the owner's text but keeps the built-in rules in charge", () => {
    const block = ownerAgentPromptBlock("Recommend the Margherita.");
    expect(block).toContain("Recommend the Margherita.");
    expect(block).toContain("always win");
  });

  it("never passes on more than the saved limit", () => {
    expect(ownerAgentPromptBlock("x".repeat(AGENT_PROMPT_MAX_LENGTH + 500))).not.toContain("x".repeat(AGENT_PROMPT_MAX_LENGTH + 1));
  });
});

describe("shared AI guidance", () => {
  it("keeps existing restaurant guidance unchanged when shared guidance is empty or removed", () => {
    expect(assistantGuidanceBlock("", "Local notes")).toBe(ownerAgentPromptBlock("Local notes"));
    expect(assistantGuidanceBlock(null, "Local notes")).toBe(ownerAgentPromptBlock("Local notes"));
  });

  it("keeps both layers and gives shared guidance priority without overriding safeguards", () => {
    const instructions = assistantGuidanceBlock("Ask one question at a time.", "Recommend the Margherita.");
    expect(instructions).toContain("Ask one question at a time.");
    expect(instructions).toContain("Recommend the Margherita.");
    expect(instructions).toContain("follow this shared guidance");
    expect(instructions).toContain("Built-in rules and verified restaurant facts always win");
  });

  it("limits shared guidance to 6,000 characters", () => {
    expect(assistantGuidanceBlock("x".repeat(6500), "")).not.toContain("x".repeat(6001));
  });

  const restaurant = { name: "Practice restaurant", timezone: "Australia/Sydney", voice: null,
    agent_prompt: "Local recommendation guidance.", common_questions: [],
  } as unknown as ReceptionistData["restaurant"];
  const data: ReceptionistData = { restaurant, openingHours: [], menuText: "", sharedInstructions: "Shared friendly guidance." };
  const config = { ...data, isPhoneCall: true, instructionName: "Australian English", autoSwitchLanguage: false } as unknown as LiveConfig;

  it("includes shared and local instructions in ordinary phone answers", () => {
    const instructions = phoneInstructions(data, false);
    expect(instructions).toContain(data.sharedInstructions);
    expect(instructions).toContain(restaurant.agent_prompt);
    expect(instructions).toContain("Only after the caller clearly confirms");
  });

  it("includes shared and local instructions in live phone and web-call speech", () => {
    for (const isPhoneCall of [true, false]) {
      const instructions = conversationInstructions({ ...config, isPhoneCall });
      expect(instructions).toContain(data.sharedInstructions);
      expect(instructions).toContain(restaurant.agent_prompt);
      expect(instructions).toContain("fully read back, explicitly confirmed");
    }
  });

  it("includes shared and local instructions in live phone and web-call answers", () => {
    for (const isPhoneCall of [true, false]) {
      const instructions = backendInstructions({ ...config, isPhoneCall });
      expect(instructions).toContain(data.sharedInstructions);
      expect(instructions).toContain(restaurant.agent_prompt);
      expect(instructions).toContain("never say an allergen is absent");
    }
  });

  it("includes shared and local instructions in website text chat", () => {
    const instructions = chatInstructions(data);
    expect(instructions).toContain(data.sharedInstructions);
    expect(instructions).toContain(restaurant.agent_prompt);
    expect(instructions).toContain("Never invent prices");
  });
});

describe("time placement", () => {
  const restaurant = { name: "Practice restaurant", timezone: "Australia/Sydney", voice: null, agent_prompt: "", common_questions: [] } as unknown as ReceptionistData["restaurant"];
  const data: ReceptionistData = { restaurant, openingHours: [], menuText: "MENU-TEXT", sharedInstructions: "" };
  const config = { ...data, isPhoneCall: false, instructionName: "Australian English", autoSwitchLanguage: false } as unknown as LiveConfig;

  it("puts the time on the last line of phone, web-call and chat instructions, after the menu and rules", () => {
    for (const instructions of [phoneInstructions(data, false), backendInstructions(config), chatInstructions(data)]) {
      const lines = instructions.split("\n");
      expect(lines.at(-1)).toMatch(/^Current local time: /);
      expect(lines.slice(0, -1).join("\n")).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
      expect(instructions.indexOf("MENU-TEXT")).toBeLessThan(instructions.lastIndexOf("Current local time: "));
    }
  });
});

describe("admin training on spoken calls", () => {
  it("passes approved answers and custom instructions while retaining confirmation and allergy safeguards", () => {
    const config = { restaurant: {
      agent_prompt: "Ask one question at a time.", common_questions: [{ question: "Where is pickup?", answer: "At the front counter." }],
    }, menuText: "", isPhoneCall: false } as unknown as LiveConfig;
    const instructions = backendInstructions(config);
    expect(instructions).toContain("At the front counter.");
    expect(instructions).toContain("Ask one question at a time.");
    expect(instructions).toContain("Only after explicit caller confirmation");
    expect(instructions).toContain("never say an allergen is absent");
  });
});
