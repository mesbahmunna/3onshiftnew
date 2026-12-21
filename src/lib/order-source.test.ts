import { describe, expect, it } from "vitest";
import { orderSourceLabel } from "./order-source";

describe("order source labels", () => {
  it("identifies customer phone calls", () => {
    expect(
      orderSourceLabel("ai", { direction: "inbound", access_source: "phone", purpose: null }),
    ).toBe("Phone");
    expect(
      orderSourceLabel("ai", {
        direction: "inbound",
        access_source: "phone",
        purpose: "ghl_voice",
      }),
    ).toBe("Phone call");
  });
  it("identifies web calls and web chat", () => {
    expect(
      orderSourceLabel("ai", {
        direction: "inbound",
        access_source: "browser",
        purpose: "ghl_web_call",
      }),
    ).toBe("Web Call");
    expect(
      orderSourceLabel("ai", {
        direction: "inbound",
        access_source: "browser",
        purpose: "ghl_web_chat",
      }),
    ).toBe("Web Chat");
  });
  it("identifies website text chat", () => {
    expect(
      orderSourceLabel("ai", {
        direction: "inbound",
        access_source: "browser",
        purpose: "website_chat",
      }),
    ).toBe("Chat");
  });
  it("identifies website voice calls", () => {
    expect(
      orderSourceLabel("ai", {
        direction: "inbound",
        access_source: "browser",
        purpose: "website_widget",
      }),
    ).toBe("Web call");
  });
  it("keeps test orders separate even with live channel metadata", () => {
    expect(
      orderSourceLabel("test", { direction: "inbound", access_source: "phone", purpose: null }),
    ).toBe("Test order");
  });
  it("keeps linked test calls separate even when the order source is ai", () => {
    expect(
      orderSourceLabel("ai", {
        direction: "test",
        access_source: "browser",
        purpose: "website_widget",
      }),
    ).toBe("Test order");
  });
  it("does not guess when channel metadata is missing", () => {
    expect(orderSourceLabel("ai", null)).toBe("AI order — source unavailable");
    expect(
      orderSourceLabel("ai", { direction: "inbound", access_source: "browser", purpose: null }),
    ).toBe("AI order — source unavailable");
  });
  it("preserves manual and unlinked test labels", () => {
    expect(orderSourceLabel("manual", null)).toBe("Manual order");
    expect(orderSourceLabel("test", null)).toBe("Test order");
  });
});
