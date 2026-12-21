// Pure rules for recording phone calls: the caller notice, how long audio is kept, and the provider instructions.
import { xmlEscape } from "./phone-rules";

export const PHONE_RECORDING_PATH = "/api/public/phone/recording";
export const RECORDING_BUCKET = "call-recordings";
export const RECORDING_NOTICE = "This call may be recorded for quality and order accuracy.";
export const RECORDING_RETENTION_CHOICES = [30, 90] as const;
export type RecordingRetentionDays = (typeof RECORDING_RETENTION_CHOICES)[number];
/** How long a private play link stays valid. */
export const RECORDING_LINK_SECONDS = 300;
export const RECORDING_MAX_BYTES = 50 * 1024 * 1024;
/** After this many failed tries the audio is given up on and its entry removed at clean-up. */
export const RECORDING_MAX_ATTEMPTS = 5;

/** Recording happens only when the restaurant's switch is on. */
export function shouldRecordCall(
  restaurant: { call_recording_enabled?: boolean | null | undefined } | null | undefined,
): boolean {
  return restaurant?.call_recording_enabled === true;
}

export function normaliseRetentionDays(value: unknown): RecordingRetentionDays {
  return value === 90 ? 90 : 30;
}

/** The moment a recording made at `recordedAtMs` must be deleted. */
export function recordingExpiry(recordedAtMs: number, retentionDays: unknown): Date {
  return new Date(recordedAtMs + normaliseRetentionDays(retentionDays) * 24 * 60 * 60 * 1000);
}

export function recordingIsExpired(expiresAt: string, nowMs: number): boolean {
  return new Date(expiresAt).getTime() <= nowMs;
}

/** The greeting stays exactly as written; the notice is a separate sentence spoken before it, only while recording. */
export function greetingWithRecordingNotice(greeting: string, recording: boolean): string {
  return recording ? `${RECORDING_NOTICE} ${greeting}` : greeting;
}

export function recordingCallbackUrl(host: string): string {
  return `https://${host}${PHONE_RECORDING_PATH}`;
}

/** Starts recording the whole call from this point; used before the usual phone voice connects. */
export function startRecordingTwiml(host: string): string {
  return `<Start><Recording channels="dual" trim="do-not-trim" recordingStatusCallback="${xmlEscape(recordingCallbackUrl(host))}" recordingStatusCallbackEvent="completed absent" /></Start>`;
}

/** True when a voice call is missing recording or transcript, or a web chat is missing transcript. */
export function needsCallLogSync(
  call:
    | {
        purpose?: string | null;
        transcript?: string | null;
        recordings?: { status: string }[] | null;
        call_recordings?: { status: string }[] | null;
      }
    | null
    | undefined,
): boolean {
  if (!call) return false;
  const hasTranscript = Boolean(call.transcript?.trim());
  if (call.purpose === "ghl_web_chat") {
    return !hasTranscript;
  }
  const recs = call.recordings ?? call.call_recordings ?? [];
  const hasReadyRecording = recs.some((r) => r.status === "ready");
  return !hasTranscript || !hasReadyRecording;
}

/** Attributes that record one dialled leg only (the direct AI connection), so a later staff handover is not recorded. */
export function dialRecordingAttributes(host: string): string {
  return ` record="record-from-answer-dual" recordingStatusCallback="${xmlEscape(recordingCallbackUrl(host))}" recordingStatusCallbackEvent="completed absent"`;
}

export function isRecordingSid(value: unknown): value is string {
  return typeof value === "string" && /^RE[0-9a-f]{32}$/i.test(value);
}

export function recordingStoragePath(
  restaurantId: string,
  callId: string,
  recordingSid: string,
): string {
  return `${restaurantId}/${callId}/${recordingSid}.mp3`;
}

/** "4:07" for a play button; empty when the length is unknown. */
export function formatRecordingLength(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "";
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
