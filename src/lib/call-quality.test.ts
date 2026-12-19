import { describe, expect, it } from "vitest";
import {
  CALL_QUALITIES,
  ECONOMY_CALL_MODEL,
  PREMIUM_CALL_MODEL,
  normaliseCallQuality,
  phoneModelFor,
} from "./call-quality";
import { VOICE_LANGUAGES, phoneVoiceFor } from "./voice-config";

describe("call quality", () => {
  it("keeps the stronger text-chat model and Premium voice fallback unchanged", () => {
    expect(PREMIUM_CALL_MODEL).toBe("openai/gpt-6.1-sol");
    for (const raw of [null, undefined, "", "ECONOMY", "cheap"]) {
      expect(normaliseCallQuality(raw)).toBe("premium");
    }
  });

  it("uses GPT-5.4 mini for phone and Website Talk regardless of the saved voice mode", () => {
    for (const raw of ["premium", "economy", null, undefined, "", "cheap"])
      expect(phoneModelFor(raw)).toBe("openai/gpt-5.4-mini");
    expect(ECONOMY_CALL_MODEL).toBe("openai/gpt-5.4-mini");
  });

  it("gives every selectable voice a valid phone voice in both modes", () => {
    for (const quality of CALL_QUALITIES)
      for (const lang of VOICE_LANGUAGES)
        for (const option of lang.voices) {
          const v = phoneVoiceFor(lang.code, option.id, quality);
          if (v.ttsProvider === "google") expect(v.voice).toBe(option.twilioVoice);
          else expect(v.voice).toMatch(/^[A-Z][a-z]+-Neural$/);
          if (quality === "premium") expect(v.ttsProvider).toBe("google");
        }
  });

  it("uses a Polly Neural voice on Economy where one exists and keeps the usual voice where none does", () => {
    expect(phoneVoiceFor("en-AU", "quartz", "economy")).toEqual({ ttsProvider: "Amazon", voice: "Olivia-Neural" });
    expect(phoneVoiceFor("en-GB", "ballad", "economy")).toEqual({ ttsProvider: "Amazon", voice: "Arthur-Neural" });
    // No masculine Australian, Vietnamese or Bengali Polly Neural voice is listed.
    expect(phoneVoiceFor("en-AU", "ripple", "economy")).toEqual({ ttsProvider: "google", voice: "en-AU-Chirp3-HD-Charon" });
    for (const code of ["vi-VN", "bn-IN", "ar-XA"])
      expect(phoneVoiceFor(code, null, "economy").ttsProvider).toBe("google");
  });
});
