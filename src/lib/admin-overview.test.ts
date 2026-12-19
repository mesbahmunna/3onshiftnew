import { describe, expect, it } from "vitest";
import {
  changePercent,
  dateRangeBounds,
  hasGoneSilent,
  isUsageSpike,
  overviewRange,
  parseOverviewPeriod,
  setupFunnel,
} from "./admin-overview";

// 9 December 2026, 2:38 pm in Sydney (UTC+11)
const now = new Date("2026-12-09T03:38:00Z");

describe("overviewRange", () => {
  it("starts today at Sydney midnight and compares with the same length before", () => {
    const range = overviewRange("today", now);
    expect(range.from.toISOString()).toBe("2026-12-08T13:00:00.000Z");
    expect(range.to).toBe(now);
    expect(range.previousTo).toEqual(range.from);
    expect(range.from.getTime() - range.previousFrom.getTime()).toBe(
      now.getTime() - range.from.getTime(),
    );
  });

  it("covers seven calendar days including today", () => {
    expect(overviewRange("7d", now).from.toISOString()).toBe("2026-12-02T13:00:00.000Z");
  });

  it("falls back to 7 days for an unknown period", () => {
    expect(parseOverviewPeriod("year")).toBe("7d");
    expect(parseOverviewPeriod("30d")).toBe("30d");
  });
});

describe("changePercent", () => {
  it("compares with the previous period and reports nothing when it was empty", () => {
    expect(changePercent(12, 10)).toBe(20);
    expect(changePercent(5, 10)).toBe(-50);
    expect(changePercent(5, 0)).toBeNull();
  });
});

describe("setupFunnel", () => {
  it("counts restaurants at each setup step", () => {
    const base = {
      hasDetails: false,
      menuItems: 0,
      hasNumber: false,
      hadPhoneCall: false,
      isLive: false,
    };
    const funnel = setupFunnel([
      base,
      { ...base, hasDetails: true, menuItems: 4 },
      { hasDetails: true, menuItems: 9, hasNumber: true, hadPhoneCall: true, isLive: true },
    ]);
    expect(funnel.map((step) => step.count)).toEqual([3, 2, 2, 1, 1, 1]);
  });
});

describe("hasGoneSilent", () => {
  it("flags only restaurants whose last real call is over 7 days old", () => {
    expect(hasGoneSilent("2026-12-01T00:00:00Z", now)).toBe(true);
    expect(hasGoneSilent("2026-12-05T00:00:00Z", now)).toBe(false);
    expect(hasGoneSilent(null, now)).toBe(false);
  });
});

describe("dateRangeBounds", () => {
  it("covers whole Sydney days, the last one included", () => {
    expect(dateRangeBounds("2026-12-08", "2026-12-09")).toEqual({
      from: "2026-12-07T13:00:00.000Z",
      to: "2026-12-09T13:00:00.000Z",
    });
    expect(dateRangeBounds(undefined, undefined)).toEqual({ from: null, to: null });
  });
});

describe("isUsageSpike", () => {
  it("flags minutes that doubled and grew by at least 10", () => {
    expect(isUsageSpike(40, 15)).toBe(true);
    expect(isUsageSpike(12, 0)).toBe(true);
    expect(isUsageSpike(8, 2)).toBe(false);
    expect(isUsageSpike(60, 45)).toBe(false);
  });
});
