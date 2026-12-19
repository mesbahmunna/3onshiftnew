/** Admin call-quality choices select phone speech; both voice channels use the owner's chosen mini answering model. */
export const CALL_QUALITIES = ["premium", "economy", "live"] as const;
export type CallQuality = (typeof CALL_QUALITIES)[number];

export const PREMIUM_CALL_MODEL = "openai/gpt-6.1-sol";
export const ECONOMY_CALL_MODEL = "openai/gpt-5.4-mini";
export type PhoneCallModel = typeof PREMIUM_CALL_MODEL | typeof ECONOMY_CALL_MODEL;

export const CALL_QUALITY_LABELS: Record<CallQuality, string> = {
  premium: "Premium",
  economy: "Economy (trial)",
  live: "GPT Live (test)",
};

/** Anything unrecognised is treated as Premium, so a bad value can never downgrade a restaurant's calls. */
export function normaliseCallQuality(raw: string | null | undefined): CallQuality {
  return raw === "economy" || raw === "live" ? raw : "premium";
}

export function phoneModelFor(_raw: string | null | undefined): PhoneCallModel {
  return ECONOMY_CALL_MODEL;
}

/**
 * A phone call speaks through GPT Live only for a restaurant an admin set to "live" while the phone bridge is configured.
 * Every other call keeps the existing phone voice system, so setting up the bridge never switches anyone by itself.
 */
export function usesLivePhoneSpeech(raw: string | null | undefined, bridgeReady: boolean): boolean {
  return bridgeReady && normaliseCallQuality(raw) === "live";
}
