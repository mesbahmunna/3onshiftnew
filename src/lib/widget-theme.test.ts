import { describe, expect, it } from "vitest";
import {
  contrastTextColor,
  formatChatGreeting,
  normaliseHexColor,
  normaliseWidgetIcon,
} from "./widget-theme";

describe("widget-theme", () => {
  it("normalises valid 6-digit hex colours and falls back otherwise", () => {
    expect(normaliseHexColor("#EA580C")).toBe("#ea580c");
    expect(normaliseHexColor("not-a-color")).toBe("#0f172a");
  });

  it("picks high-contrast foreground text colours", () => {
    expect(contrastTextColor("#0f172a")).toBe("#ffffff");
    expect(contrastTextColor("#fde047")).toBe("#0f172a");
  });

  it("validates widget icon choices", () => {
    expect(normaliseWidgetIcon("utensils")).toBe("utensils");
    expect(normaliseWidgetIcon("unknown")).toBe("bot");
  });

  it("adapts phone greetings for website text chat", () => {
    expect(
      formatChatGreeting("Mesbah", "Thanks for calling Mesbah. How can I help you today?"),
    ).toBe("Thanks for messaging Mesbah. How can I help you today?");
    expect(formatChatGreeting("Mesbah", "")).toBe(
      "Hi, thanks for visiting Mesbah. How can I help you today?",
    );
  });
});
