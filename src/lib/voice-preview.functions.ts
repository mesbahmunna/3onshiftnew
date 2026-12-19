import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  PUBLIC_CUISINE_VOICE_SCRIPTS,
  PUBLIC_REGION_AGENT_VOICES,
  buildVoicePreviewInput,
  type PublicAuAgentVoiceId,
  type PublicCuisineSampleKey,
} from "@/lib/voice-config";

const VOICE_PREVIEW_MODEL = "gpt-4o-mini-tts" as const;

const voicePreviewSchema = z.object({
  voice: z.string().trim().max(64).optional(),
  greeting: z.string().trim().max(400).optional(),
  receptionistName: z.string().trim().max(120).optional(),
  restaurantName: z.string().trim().max(160).optional(),
});

async function synthesizeSpeechDataUrl(options: {
  voice?: string | undefined;
  greeting?: string | undefined;
  receptionistName?: string | undefined;
  restaurantName?: string | undefined;
}) {
  const apiKey = process.env["OPENAI_API_KEY"]?.trim();
  if (!apiKey) {
    throw new Error("Voice preview is unavailable because OPENAI_API_KEY is not configured.");
  }

  const preview = buildVoicePreviewInput({
    voice: options.voice,
    greeting: options.greeting,
    receptionistName: options.receptionistName,
    restaurantName: options.restaurantName,
  });

  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: VOICE_PREVIEW_MODEL,
      input: preview.text,
      instructions: preview.instructions,
      voice: preview.ttsVoice,
      response_format: "mp3",
    }),
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`Voice preview failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0) {
    throw new Error("Voice preview returned empty audio. Please try again.");
  }

  const mime = response.headers.get("content-type")?.trim() || "audio/mpeg";
  return {
    audioDataUrl: `data:${mime};base64,${bytes.toString("base64")}`,
    sampleText: preview.text,
  };
}

/**
 * Generates a short MP3 voice sample on the server directly via OpenAI
 * so owners and admins can audition their receptionist voice, language, and accent.
 */
export const previewReceptionistVoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(voicePreviewSchema)
  .handler(async ({ data }) =>
    synthesizeSpeechDataUrl({
      voice: data.voice,
      greeting: data.greeting,
      receptionistName: data.receptionistName,
      restaurantName: data.restaurantName,
    }),
  );

const publicSampleKeys = Object.keys(PUBLIC_CUISINE_VOICE_SCRIPTS) as [
  PublicCuisineSampleKey,
  ...PublicCuisineSampleKey[],
];
const publicVoiceIds = PUBLIC_REGION_AGENT_VOICES.map((v) => v.id) as [
  PublicAuAgentVoiceId,
  ...PublicAuAgentVoiceId[],
];

const publicVoiceCache = new Map<string, { audioDataUrl: string; sampleText: string }>();

const publicSampleSchema = z.object({
  sampleKey: z.enum(publicSampleKeys),
  voice: z.enum(publicVoiceIds).default("en-AU:coral"),
});

/**
 * Generates and caches a pre-approved public cuisine sample using the exact
 * 3onShift receptionist voice model without accepting arbitrary public text.
 */
export const previewPublicCuisineVoice = createServerFn({ method: "POST" })
  .inputValidator(publicSampleSchema)
  .handler(async ({ data }) => {
    const cacheKey = `${data.voice}:${data.sampleKey}`;
    const cached = publicVoiceCache.get(cacheKey);
    if (cached) {
      return { ok: true as const, ...cached };
    }

    const script = PUBLIC_CUISINE_VOICE_SCRIPTS[data.sampleKey];
    try {
      const generated = await synthesizeSpeechDataUrl({
        voice: data.voice,
        greeting: script,
      });
      publicVoiceCache.set(cacheKey, generated);
      return { ok: true as const, ...generated };
    } catch (err) {
      return {
        ok: false as const,
        error:
          err instanceof Error
            ? err.message
            : "Live AI voice preview is unavailable right now.",
      };
    }
  });
