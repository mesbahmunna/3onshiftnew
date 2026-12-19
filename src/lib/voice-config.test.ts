import { describe, expect, it } from "vitest";
import {
  PUBLIC_AU_AGENT_VOICES,
  PUBLIC_CUISINE_VOICE_SCRIPTS,
  VOICE_LANGUAGES,
  buildVoicePreviewInput,
  encodeVoiceSetting,
  findLanguageOption,
  isValidVoiceSetting,
  resolveVoiceConfig,
} from "./voice-config";

describe("voice-config", () => {
  it("preserves legacy quartz and ripple defaults", () => {
    expect(resolveVoiceConfig("quartz")).toMatchObject({
      languageCode: "en-AU",
      liveVoice: "quartz",
      twilioLanguage: "en-AU",
      twilioVoice: "en-AU-Chirp3-HD-Aoede",
      autoSwitchLanguage: true,
    });
    expect(resolveVoiceConfig("ripple")).toMatchObject({
      languageCode: "en-AU",
      liveVoice: "ripple",
      twilioVoice: "en-AU-Chirp3-HD-Charon",
    });
  });

  it("encodes and resolves language, voice, and auto-switch flag", () => {
    const encoded = encodeVoiceSetting({
      languageCode: "en-GB",
      voiceId: "sage",
      autoSwitchLanguage: false,
    });
    expect(encoded).toBe("en-GB:sage:fixed");
    expect(isValidVoiceSetting(encoded)).toBe(true);
    expect(resolveVoiceConfig(encoded)).toMatchObject({
      languageCode: "en-GB",
      liveVoice: "sage",
      twilioLanguage: "en-GB",
      twilioVoice: "en-GB-Chirp3-HD-Aoede",
      autoSwitchLanguage: false,
    });
  });

  it("rejects unknown voice configurations", () => {
    expect(isValidVoiceSetting("xx-XX:unknown")).toBe(false);
    expect(isValidVoiceSetting("en-AU:quartz:invalid")).toBe(false);
    expect(isValidVoiceSetting("en-AU:sage")).toBe(false);
  });

  it("finds supported language options by code or name", () => {
    expect(findLanguageOption("it-IT")?.twilioLanguage).toBe("it-IT");
    expect(findLanguageOption("Mandarin Chinese")?.code).toBe("zh-CN");
  });

  it("builds voice preview inputs for legacy and custom voices", () => {
    const quartzPreview = buildVoicePreviewInput({
      voice: "quartz",
      greeting: "Thanks for calling Mesbah! How can I help?",
    });
    expect(quartzPreview.ttsVoice).toBe("coral");
    expect(quartzPreview.text).toBe("Thanks for calling Mesbah! How can I help?");
    expect(quartzPreview.instructions).toContain("Australian English");

    const ripplePreview = buildVoicePreviewInput({ voice: "ripple" });
    expect(ripplePreview.ttsVoice).toBe("cedar");
    expect(ripplePreview.text.length).toBeGreaterThan(10);
  });

  it("uses localized samples for non-English voices when greeting is default English", () => {
    const italianPreview = buildVoicePreviewInput({
      voice: "it-IT:coral",
      greeting: "Thanks for calling Bistro Roma. How can I help you today?",
    });
    expect(italianPreview.languageCode).toBe("it-IT");
    expect(italianPreview.text).toContain("Buongiorno");

    const customFrench = buildVoicePreviewInput({
      voice: "fr-FR:alloy",
      greeting: "Bienvenue chez Bistro Paris, comment puis-je vous aider ?",
    });
    expect(customFrench.text).toBe("Bienvenue chez Bistro Paris, comment puis-je vous aider ?");
  });

  it("provides a valid preview config for every configured language and voice", () => {
    for (const lang of VOICE_LANGUAGES) {
      for (const voice of lang.voices) {
        const preview = buildVoicePreviewInput({
          voice: encodeVoiceSetting({
            languageCode: lang.code,
            voiceId: voice.id,
            autoSwitchLanguage: true,
          }),
        });
        expect(preview.text.trim().length).toBeGreaterThan(0);
        expect(preview.ttsVoice.length).toBeGreaterThan(0);
        expect(preview.instructions).toContain(lang.instructionName);
      }
    }
  });

  it("maps public cuisine voice preview presets onto Australian agent TTS settings", () => {
    for (const voice of PUBLIC_AU_AGENT_VOICES) {
      const preview = buildVoicePreviewInput({
        voice: voice.id,
        greeting: PUBLIC_CUISINE_VOICE_SCRIPTS["homepage:pizza"],
      });
      expect(preview.languageCode).toBe("en-AU");
      expect(["coral", "cedar"]).toContain(preview.ttsVoice);
      expect(preview.instructions).toContain("Australian English");
      expect(preview.text).toContain("Tony");
    }
  });
});

describe("every voice an owner can pick", () => {
  it("resolves to a phone voice in the same language and a website talk voice", () => {
    for (const lang of VOICE_LANGUAGES) {
      for (const option of lang.voices) {
        const saved = encodeVoiceSetting({
          languageCode: lang.code,
          voiceId: option.id,
          autoSwitchLanguage: true,
        });
        expect(isValidVoiceSetting(saved)).toBe(true);
        const resolved = resolveVoiceConfig(saved);
        expect(resolved.liveVoice).toBe(option.id);
        expect(resolved.twilioLanguage).toBe(lang.twilioLanguage);
        expect(resolved.twilioVoice).toBe(option.twilioVoice);
        expect(resolved.twilioVoice.startsWith(`${lang.twilioLanguage}-Chirp3-HD-`)).toBe(true);
      }
    }
  });
});
