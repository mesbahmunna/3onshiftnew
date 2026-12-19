import { describe, expect, it } from "vitest";
import {
  DEFAULT_GHL_WIDGET_SCRIPT_URL,
  buildGhlEmbedCode,
  buildGhlInjectedEmbedJs,
  deriveGhlResourcesUrl,
  normaliseGhlWebChannelMode,
  parseGhlWidgetInput,
} from "./ghl-widget";

describe("parseGhlWidgetInput", () => {
  it("accepts an empty value", () => {
    expect(parseGhlWidgetInput("   ")).toEqual({
      widgetId: "",
      scriptUrl: DEFAULT_GHL_WIDGET_SCRIPT_URL,
    });
  });

  it("accepts a raw alphanumeric widget ID", () => {
    expect(parseGhlWidgetInput("67b123abc456def789012345")).toEqual({
      widgetId: "67b123abc456def789012345",
      scriptUrl: DEFAULT_GHL_WIDGET_SCRIPT_URL,
    });
  });

  it("extracts widget ID and LeadConnector src from a pasted GHL script snippet", () => {
    const snippet = `<script
      src="https://beta.leadconnectorhq.com/loader.js"
      data-resources-url="https://beta.leadconnectorhq.com/chat-widget/loader.js"
      data-widget-id="67f8aa112233445566778899">
    </script>`;

    expect(parseGhlWidgetInput(snippet)).toEqual({
      widgetId: "67f8aa112233445566778899",
      scriptUrl: "https://beta.leadconnectorhq.com/loader.js",
    });
  });

  it("rejects non-LeadConnector script hosts to prevent XSS", () => {
    const evil = `<script src="https://evil.example.com/loader.js" data-widget-id="67f8aa112233445566778899"></script>`;
    expect(() => parseGhlWidgetInput(evil)).toThrow(/LeadConnector/i);
  });

  it("rejects malformed widget IDs containing HTML or spaces", () => {
    expect(() => parseGhlWidgetInput('<img onerror="alert(1)">')).toThrow();
    expect(() => parseGhlWidgetInput("bad id with spaces")).toThrow();
    expect(() => parseGhlWidgetInput("short")).toThrow();
  });
});

describe("buildGhlEmbedCode and buildGhlInjectedEmbedJs", () => {
  it("builds a complete LeadConnector script snippet", () => {
    const html = buildGhlEmbedCode({
      widgetId: "67f8aa112233445566778899",
      scriptUrl: "https://widgets.leadconnectorhq.com/loader.js",
    });
    expect(html).toContain('src="https://widgets.leadconnectorhq.com/loader.js"');
    expect(html).toContain(
      'data-resources-url="https://widgets.leadconnectorhq.com/chat-widget/loader.js"',
    );
    expect(html).toContain('data-widget-id="67f8aa112233445566778899"');
  });

  it("derives resources URL for beta host", () => {
    expect(deriveGhlResourcesUrl("https://beta.leadconnectorhq.com/loader.js")).toBe(
      "https://beta.leadconnectorhq.com/chat-widget/loader.js",
    );
  });

  it("builds safe loader JavaScript for /api/public/widget/embed.js", () => {
    const js = buildGhlInjectedEmbedJs({
      widgetId: "67f8aa112233445566778899",
      scriptUrl: "https://widgets.leadconnectorhq.com/loader.js",
    });
    expect(js).toContain('"https://widgets.leadconnectorhq.com/loader.js"');
    expect(js).toContain('"67f8aa112233445566778899"');
    expect(js).toContain("data-resources-url");
  });
});

describe("normaliseGhlWebChannelMode", () => {
  it("defaults to ghl unless explicitly native", () => {
    expect(normaliseGhlWebChannelMode(undefined)).toBe("ghl");
    expect(normaliseGhlWebChannelMode("ghl")).toBe("ghl");
    expect(normaliseGhlWebChannelMode("native")).toBe("native");
  });
});
