/**
 * The public live demo runs on the owner's own restaurant, shown exactly as that restaurant set it up:
 * its real name, assistant name, greeting, menu and hours. Nothing is relabelled.
 */
export const MARKETING_DEMO_SLUG = "abc-7044cf";

export const MARKETING_DEMO_WIDGET = {
  mode: "ghl",
  widgetId: "6b28ca73052092fd60929efc",
  scriptUrl: "https://widgets.leadconnectorhq.com/loader.js",
  resourcesUrl: "https://widgets.leadconnectorhq.com/chat-widget/loader.js",
} as const;

/** Name used in marketing copy around the embeds; the embeds themselves show the restaurant's saved details. */
export const MARKETING_DEMO_DISPLAY = { name: "ABC Pizza" } as const;

export type MarketingDemoDisplay = { name: string; receptionistName: string; greeting: string };

/** The router parses "1" as a number and rewrites the address with the validated boolean, so accept each form. */
export function parseDemoFlag(value: unknown): boolean {
  return value === "1" || value === 1 || value === true;
}

/** No relabelling: the owner asked for the demo restaurant to appear as itself (Dec 2026). */
export function marketingDemoDisplay(_input: {
  slug: string;
  demoFlag: boolean;
  embedded: boolean;
}): MarketingDemoDisplay | null {
  return null;
}

export function demoWidgetSrc(mode: "chat" | "talk", color = "#F35C02"): string {
  return `/widget/${MARKETING_DEMO_SLUG}?color=${encodeURIComponent(color)}&mode=${mode}&demo=1`;
}

export function demoReserveSrc(): string {
  return `/reserve/${MARKETING_DEMO_SLUG}?demo=1`;
}

export const DEMO_MODES = ["phone", "website", "booking"] as const;
export type DemoMode = (typeof DEMO_MODES)[number];

export function parseDemoMode(value: unknown): DemoMode | undefined {
  return DEMO_MODES.find((mode) => mode === value);
}

export const DEMO_SAMPLE_NOTICE = "";
