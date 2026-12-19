import { describe, expect, it } from "vitest";
import { CALL_QUALITIES, normaliseCallQuality, usesLivePhoneSpeech } from "./call-quality";
import { bridgeDialFailed } from "./phone-rules";
import { conversationRelayConnect } from "./phone-twiml";

describe("GPT Live phone speech switch", () => {
  it("uses GPT Live only for a restaurant set to the test choice while the bridge is set up", () => {
    expect(usesLivePhoneSpeech("live", true)).toBe(true);
    // Setting up the bridge alone never switches a restaurant.
    for (const raw of ["premium", "economy", null, undefined, "", "LIVE", "anything"])
      expect(usesLivePhoneSpeech(raw, true)).toBe(false);
    // The test choice without a bridge keeps the current phone voice.
    for (const quality of CALL_QUALITIES) expect(usesLivePhoneSpeech(quality, false)).toBe(false);
  });

  it("keeps the saved test choice and treats unknown values as Premium", () => {
    expect(normaliseCallQuality("live")).toBe("live");
    expect(normaliseCallQuality("Live")).toBe("premium");
  });

  it("falls back to the usual phone voice only when the bridge never took the call", () => {
    for (const status of ["failed", "busy", "no-answer", "canceled"])
      expect(bridgeDialFailed(status)).toBe(true);
    for (const status of ["completed", "answered", "", null, undefined])
      expect(bridgeDialFailed(status)).toBe(false);
  });

  it("gives a test-choice restaurant the Premium phone voice when it falls back", () => {
    const restaurant = { name: "Test & Co", greeting: "", voice: null };
    const live = conversationRelayConnect("example.com", { ...restaurant, call_quality: "live" });
    const premium = conversationRelayConnect("example.com", { ...restaurant, call_quality: "premium" });
    expect(live).toBe(premium);
    expect(live).toContain('url="wss://example.com/api/public/phone/relay"');
    expect(live).toContain('action="https://example.com/api/public/phone/after"');
    expect(live).toContain('ttsProvider="google"');
    expect(live).toContain("Test &amp; Co");
  });
});
