export const DEFAULT_GHL_WIDGET_SCRIPT_URL = "https://widgets.leadconnectorhq.com/loader.js";

const ALLOWED_GHL_WIDGET_HOSTS = new Set([
  "widgets.leadconnectorhq.com",
  "beta.leadconnectorhq.com",
  "services.leadconnectorhq.com",
  "stcdn.leadconnectorhq.com",
]);

const GHL_WIDGET_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/;

export type GhlWebChannelMode = "ghl" | "native";

export interface PublicGhlWebWidget {
  mode: GhlWebChannelMode;
  widgetId: string;
  scriptUrl: string;
}

export function normaliseGhlWebChannelMode(value: unknown): GhlWebChannelMode {
  return value === "native" ? "native" : "ghl";
}

export function isValidGhlWidgetId(value: string): boolean {
  return GHL_WIDGET_ID_RE.test(value.trim());
}

export function isValidGhlWidgetScriptUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    return ALLOWED_GHL_WIDGET_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function normaliseGhlWidgetScriptUrl(raw?: string | null): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return DEFAULT_GHL_WIDGET_SCRIPT_URL;
  if (!isValidGhlWidgetScriptUrl(trimmed)) {
    throw new Error(
      "Widget script URL must be an HTTPS LeadConnector URL (widgets.leadconnectorhq.com or beta.leadconnectorhq.com).",
    );
  }
  return new URL(trimmed).toString();
}

export function deriveGhlResourcesUrl(scriptUrl: string): string {
  const normalised = normaliseGhlWidgetScriptUrl(scriptUrl);
  const parsed = new URL(normalised);
  if (parsed.pathname.includes("chat-widget")) {
    return normalised;
  }
  return `${parsed.origin}/chat-widget/loader.js`;
}

function extractAttr(tag: string, attrName: string): string | null {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
  const match = tag.match(re);
  const value = match?.[1] ?? match?.[2] ?? null;
  return value ? value.trim() : null;
}

/**
 * Accepts either a raw GHL chat widget ID or a full `<script ... data-widget-id="...">` tag
 * copied from GoHighLevel (Sites -> Chat Widget). Validates widget ID and LeadConnector URL.
 */
export function parseGhlWidgetInput(
  raw: string,
  explicitScriptUrl?: string | null,
): { widgetId: string; scriptUrl: string } {
  const trimmed = raw.trim();
  const fallbackScriptUrl = normaliseGhlWidgetScriptUrl(explicitScriptUrl);

  if (!trimmed) {
    return { widgetId: "", scriptUrl: fallbackScriptUrl };
  }

  if (trimmed.includes("<") || /data-widget-id\s*=/i.test(trimmed)) {
    const widgetId =
      extractAttr(trimmed, "data-widget-id") ?? extractAttr(trimmed, "widget-id") ?? "";
    if (!isValidGhlWidgetId(widgetId)) {
      throw new Error(
        "Could not find a valid data-widget-id inside the pasted GoHighLevel script.",
      );
    }
    const srcAttr = extractAttr(trimmed, "src");
    const resourcesAttr = extractAttr(trimmed, "data-resources-url");
    let scriptUrl = fallbackScriptUrl;
    if (srcAttr) {
      scriptUrl = normaliseGhlWidgetScriptUrl(srcAttr);
    } else if (resourcesAttr) {
      scriptUrl = normaliseGhlWidgetScriptUrl(resourcesAttr);
    }
    return { widgetId: widgetId.trim(), scriptUrl };
  }

  if (!isValidGhlWidgetId(trimmed)) {
    throw new Error(
      "GoHighLevel Widget ID must be 8-128 letters, numbers, dashes, or underscores, or paste the full <script> snippet.",
    );
  }

  return { widgetId: trimmed, scriptUrl: fallbackScriptUrl };
}

export function buildGhlEmbedCode(opts: { widgetId: string; scriptUrl?: string | null }): string {
  const widgetId = opts.widgetId.trim();
  if (!isValidGhlWidgetId(widgetId)) {
    throw new Error("Invalid GoHighLevel Widget ID.");
  }
  const scriptUrl = normaliseGhlWidgetScriptUrl(opts.scriptUrl);
  const resourcesUrl = deriveGhlResourcesUrl(scriptUrl);
  return [
    "<script",
    `  src="${scriptUrl}"`,
    `  data-resources-url="${resourcesUrl}"`,
    `  data-widget-id="${widgetId}">`,
    "</script>",
  ].join("\n");
}

export function buildGhlInjectedEmbedJs(opts: {
  widgetId: string;
  scriptUrl?: string | null;
}): string {
  const widgetId = opts.widgetId.trim();
  if (!isValidGhlWidgetId(widgetId)) {
    throw new Error("Invalid GoHighLevel Widget ID.");
  }
  const scriptUrl = normaliseGhlWidgetScriptUrl(opts.scriptUrl);
  const resourcesUrl = deriveGhlResourcesUrl(scriptUrl);

  return `(function(){
  if (typeof document === "undefined") return;
  var widgetId = ${JSON.stringify(widgetId)};
  if (document.querySelector('script[data-widget-id="' + widgetId + '"]')) return;
  var script = document.createElement("script");
  script.src = ${JSON.stringify(scriptUrl)};
  script.async = true;
  script.setAttribute("data-resources-url", ${JSON.stringify(resourcesUrl)});
  script.setAttribute("data-widget-id", widgetId);
  script.setAttribute("data-3onshift-ghl-widget", "true");
  (document.body || document.head || document.documentElement).appendChild(script);
})();`;
}
