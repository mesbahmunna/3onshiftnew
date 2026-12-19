export const WIDGET_BRAND_NAME = "3onShift";

export const WIDGET_ICONS = [
  { id: "bot", label: "AI Robot" },
  { id: "chat", label: "Chat Bubble" },
  { id: "phone", label: "Phone" },
  { id: "sparkles", label: "Sparkles" },
  { id: "utensils", label: "Dining" },
] as const;

export type WidgetIconId = (typeof WIDGET_ICONS)[number]["id"];

export const WIDGET_COLOR_PRESETS = [
  { label: "Charcoal", hex: "#0f172a" },
  { label: "Terracotta", hex: "#ea580c" },
  { label: "Emerald", hex: "#059669" },
  { label: "Ocean", hex: "#2563eb" },
  { label: "Berry", hex: "#9333ea" },
  { label: "Crimson", hex: "#be123c" },
] as const;

export function normaliseHexColor(raw?: string | null, fallback = "#0f172a"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function contrastTextColor(hex: string): "#ffffff" | "#0f172a" {
  const clean = normaliseHexColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#0f172a" : "#ffffff";
}

export function normaliseWidgetIcon(raw?: string | null): WidgetIconId {
  return (WIDGET_ICONS as ReadonlyArray<{ id: string }>).some((item) => item.id === raw)
    ? (raw as WidgetIconId)
    : "bot";
}

/** Adapts a phone greeting like "Thanks for calling X" for website text chat. */
export function formatChatGreeting(restaurantName: string, rawGreeting?: string | null): string {
  const trimmed = rawGreeting?.trim();
  if (!trimmed) {
    return `Hi, thanks for visiting ${restaurantName}. How can I help you today?`;
  }
  return trimmed
    .replace(/\bthanks for calling\b/gi, "Thanks for messaging")
    .replace(/\bthank you for calling\b/gi, "Thank you for messaging");
}
