import { describe, expect, it } from "vitest";
import {
  RECORDING_NOTICE,
  dialRecordingAttributes,
  formatRecordingLength,
  greetingWithRecordingNotice,
  isRecordingSid,
  normaliseRetentionDays,
  recordingExpiry,
  recordingIsExpired,
  recordingStoragePath,
  shouldRecordCall,
  startRecordingTwiml,
} from "./call-recording-rules";
import { conversationRelayConnect, recordingNoticeSay } from "./phone-twiml";

const restaurant = { name: "Test Cafe", greeting: "G'day, Test Cafe here.", voice: null, call_quality: "premium" };

describe("call recording rules", () => {
  it("records only when the restaurant's switch is on", () => {
    expect(shouldRecordCall({ call_recording_enabled: true })).toBe(true);
    for (const value of [false, null, undefined]) expect(shouldRecordCall({ call_recording_enabled: value })).toBe(false);
    expect(shouldRecordCall(null)).toBe(false);
  });

  it("speaks the notice before the unchanged greeting only while recording", () => {
    expect(greetingWithRecordingNotice("Hello there.", false)).toBe("Hello there.");
    expect(greetingWithRecordingNotice("Hello there.", true)).toBe(`${RECORDING_NOTICE} Hello there.`);
    const off = conversationRelayConnect("example.com", restaurant);
    const on = conversationRelayConnect("example.com", restaurant, { recordingNotice: true });
    expect(off).not.toContain("recorded");
    expect(on).toContain(`welcomeGreeting="${RECORDING_NOTICE} G&apos;day, Test Cafe here."`);
    expect(recordingNoticeSay(restaurant)).toContain(RECORDING_NOTICE);
  });

  it("keeps recordings 30 days unless 90 is chosen", () => {
    expect(normaliseRetentionDays(90)).toBe(90);
    for (const value of [30, 0, 365, "90", null, undefined]) expect(normaliseRetentionDays(value)).toBe(30);
    const made = Date.UTC(2026, 11, 1);
    expect(recordingExpiry(made, 30).toISOString()).toBe("2026-12-31T00:00:00.000Z");
    expect(recordingExpiry(made, 90).toISOString()).toBe("2027-03-01T00:00:00.000Z");
    expect(recordingIsExpired("2026-12-31T00:00:00.000Z", Date.UTC(2026, 11, 30, 23, 59))).toBe(false);
    expect(recordingIsExpired("2026-12-31T00:00:00.000Z", Date.UTC(2026, 11, 31))).toBe(true);
  });

  it("points the provider at the signed recording address", () => {
    const start = startRecordingTwiml("example.com");
    expect(start).toContain('recordingStatusCallback="https://example.com/api/public/phone/recording"');
    expect(start.startsWith("<Start><Recording")).toBe(true);
    expect(dialRecordingAttributes("example.com")).toContain('record="record-from-answer-dual"');
  });

  it("accepts only real provider recording ids and keeps each restaurant's audio in its own folder", () => {
    expect(isRecordingSid(`RE${"a".repeat(32)}`)).toBe(true);
    for (const value of ["", "RE123", `CA${"a".repeat(32)}`, `RE${"a".repeat(32)}/../x`, null]) expect(isRecordingSid(value)).toBe(false);
    expect(recordingStoragePath("r1", "c1", "RE1")).toBe("r1/c1/RE1.mp3");
  });

  it("shows the length as minutes and seconds", () => {
    expect(formatRecordingLength(247)).toBe("4:07");
    expect(formatRecordingLength(5)).toBe("0:05");
    expect(formatRecordingLength(null)).toBe("");
  });
});
