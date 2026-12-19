import { describe, expect, it } from "vitest";
import { quietSecondsLeft } from "./test-call-rules";

describe("quiet test calls", () => {
  it("keeps a call open while it has been quiet for under 45 seconds", () => {
    expect(quietSecondsLeft(0, 0)).toBe(45);
    expect(quietSecondsLeft(1_000, 45_500)).toBe(1);
  });

  it("ends a call after 45 seconds of quiet", () => {
    expect(quietSecondsLeft(1_000, 46_000)).toBe(0);
    expect(quietSecondsLeft(1_000, 300_000)).toBe(0);
  });

  it("starts the 45 seconds again when someone speaks", () => {
    expect(quietSecondsLeft(40_000, 44_000)).toBe(41);
  });
});
