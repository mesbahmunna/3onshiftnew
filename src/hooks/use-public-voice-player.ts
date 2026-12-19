import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { PublicAuAgentVoiceId, PublicCuisineSampleKey } from "@/lib/voice-config";
import { previewPublicCuisineVoice } from "@/lib/voice-preview.functions";

export type VoicePlayerStatus = "idle" | "loading" | "playing";

/**
 * Plays server-synthesized Australian 3onShift receptionist samples on public marketing pages
 * with client-side caching and race-free cancellation.
 */
export function usePublicVoicePlayer() {
  const [status, setStatus] = useState<VoicePlayerStatus>("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestIdRef = useRef(0);
  const cacheRef = useRef(new Map<string, string>());

  const stop = useCallback(() => {
    requestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    setStatus("idle");
  }, []);

  useEffect(() => stop, [stop]);

  const toggle = useCallback(
    async (sampleKey: PublicCuisineSampleKey, voice: PublicAuAgentVoiceId) => {
      if (status !== "idle") {
        stop();
        return;
      }

      const requestId = ++requestIdRef.current;
      const cacheKey = `${voice}:${sampleKey}`;
      setStatus("loading");

      try {
        let audioDataUrl = cacheRef.current.get(cacheKey);
        if (!audioDataUrl) {
          const result = await previewPublicCuisineVoice({
            data: { sampleKey, voice },
          });
          if (requestIdRef.current !== requestId) return;
          if (!result.ok) {
            setStatus("idle");
            toast.error(result.error);
            return;
          }
          audioDataUrl = result.audioDataUrl;
          cacheRef.current.set(cacheKey, audioDataUrl);
        }

        const audio = new Audio(audioDataUrl);
        audioRef.current = audio;
        audio.onended = () => {
          if (requestIdRef.current === requestId) {
            audioRef.current = null;
            setStatus("idle");
          }
        };
        audio.onerror = () => {
          if (requestIdRef.current === requestId) {
            audioRef.current = null;
            setStatus("idle");
            toast.error("Unable to play the agent voice sample.");
          }
        };

        setStatus("playing");
        await audio.play();
      } catch (err) {
        if (requestIdRef.current !== requestId) return;
        setStatus("idle");
        toast.error(
          err instanceof Error ? err.message : "Could not play agent voice preview.",
        );
      }
    },
    [status, stop],
  );

  return { status, toggle, stop };
}
