import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { VOICE_LANGUAGES, encodeVoiceSetting, resolveVoiceConfig } from "@/lib/voice-config";
import { previewReceptionistVoice } from "@/lib/voice-preview.functions";

export function VoiceAccentFields({
  value,
  onChange,
  greeting,
  receptionistName,
  restaurantName,
}: {
  value: string;
  onChange: (nextEncoded: string) => void;
  greeting?: string | undefined;
  receptionistName?: string | undefined;
  restaurantName?: string | undefined;
}) {
  const cfg = resolveVoiceConfig(value);
  const currentLang =
    VOICE_LANGUAGES.find((l) => l.code === cfg.languageCode) ?? VOICE_LANGUAGES[0]!;
  const currentVoice =
    currentLang.voices.find((v) => v.id === cfg.liveVoice) ?? currentLang.voices[0]!;

  const [previewState, setPreviewState] = useState<"idle" | "loading" | "playing">("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestIdRef = useRef(0);

  const stopAudio = () => {
    requestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    setPreviewState("idle");
  };

  useEffect(() => stopAudio, []);

  useEffect(() => {
    stopAudio();
  }, [value]);

  const handleTogglePreview = async () => {
    if (previewState !== "idle") {
      stopAudio();
      return;
    }

    const requestId = ++requestIdRef.current;
    setPreviewState("loading");
    try {
      const result = await previewReceptionistVoice({
        data: {
          voice: value,
          ...(greeting?.trim() ? { greeting: greeting.trim() } : {}),
          ...(receptionistName?.trim() ? { receptionistName: receptionistName.trim() } : {}),
          ...(restaurantName?.trim() ? { restaurantName: restaurantName.trim() } : {}),
        },
      });
      if (requestIdRef.current !== requestId) return;

      const audio = new Audio(result.audioDataUrl);
      audioRef.current = audio;
      audio.onended = () => {
        if (requestIdRef.current === requestId) {
          audioRef.current = null;
          setPreviewState("idle");
        }
      };
      audio.onerror = () => {
        if (requestIdRef.current === requestId) {
          audioRef.current = null;
          setPreviewState("idle");
          toast.error("Unable to play the generated voice sample.");
        }
      };

      setPreviewState("playing");
      await audio.play();
    } catch (err) {
      if (requestIdRef.current !== requestId) return;
      setPreviewState("idle");
      toast.error(err instanceof Error ? err.message : "Could not generate voice preview.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="voice-language">Language &amp; accent</Label>
          <select
            id="voice-language"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={currentLang.code}
            onChange={(e) => {
              const nextLang =
                VOICE_LANGUAGES.find((l) => l.code === e.target.value) ?? VOICE_LANGUAGES[0]!;
              onChange(
                encodeVoiceSetting({
                  languageCode: nextLang.code,
                  voiceId: nextLang.voices[0]!.id,
                  autoSwitchLanguage: cfg.autoSwitchLanguage,
                }),
              );
            }}
          >
            {VOICE_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="voice-preset">Receptionist voice</Label>
          <select
            id="voice-preset"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={cfg.liveVoice}
            onChange={(e) =>
              onChange(
                encodeVoiceSetting({
                  languageCode: currentLang.code,
                  voiceId: e.target.value,
                  autoSwitchLanguage: cfg.autoSwitchLanguage,
                }),
              )
            }
          >
            {currentLang.voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3.5 py-2.5">
        <div className="space-y-0.5">
          <p className="text-sm font-medium">Preview AI voice</p>
          <p className="text-xs text-muted-foreground">
            {previewState === "playing"
              ? `Playing ${currentVoice.label}…`
              : previewState === "loading"
                ? `Generating ${currentLang.instructionName} sample…`
                : `Listen to ${currentVoice.label} before saving.`}
          </p>
        </div>
        <Button
          type="button"
          variant={previewState === "playing" ? "secondary" : "outline"}
          size="sm"
          onClick={handleTogglePreview}
          aria-label={previewState === "playing" ? "Stop voice preview" : "Play voice preview"}
        >
          {previewState === "loading" ? (
            <>
              <LoaderCircle className="animate-spin" /> Generating…
            </>
          ) : previewState === "playing" ? (
            <>
              <Square className="fill-current" /> Stop sample
            </>
          ) : (
            <>
              <Volume2 /> Test voice
            </>
          )}
        </Button>
      </div>

      <label className="flex items-center justify-between gap-4 rounded-2xl border bg-card p-4 text-sm">
        <div>
          <p className="font-medium">Auto-match caller&apos;s language</p>
          <p className="text-xs text-muted-foreground">
            Automatically switch spoken language and recognition when a caller speaks another
            supported language.
          </p>
        </div>
        <Switch
          checked={cfg.autoSwitchLanguage}
          onCheckedChange={(checked) =>
            onChange(
              encodeVoiceSetting({
                languageCode: currentLang.code,
                voiceId: cfg.liveVoice,
                autoSwitchLanguage: checked,
              }),
            )
          }
        />
      </label>
    </div>
  );
}
