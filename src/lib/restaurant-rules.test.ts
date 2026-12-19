import { describe, expect, it } from "vitest";
import {
  advanceBookingCutoffMs,
  getClosedDays,
  getOverlapWindowBounds,
  isWithinOpeningHours,
  localIsoWithOffset,
  todayYmdInTimezone,
  zonedDateTimeToUtc,
} from "./restaurant-rules";

describe("restaurant-local reservation times", () => {
  it("converts 7 pm in Melbourne correctly during daylight saving", () => {
    expect(zonedDateTimeToUtc("2026-12-08T19:00", "Australia/Melbourne")).toBe(
      "2026-12-08T08:00:00.000Z",
    );
  });

  it("converts 7 pm in Brisbane without daylight saving", () => {
    expect(zonedDateTimeToUtc("2026-12-08T19:00", "Australia/Brisbane")).toBe(
      "2026-12-08T09:00:00.000Z",
    );
  });

  it("rejects an incomplete local date", () => {
    expect(() => zonedDateTimeToUtc("2026-12-08", "Australia/Melbourne")).toThrow(
      "valid local date",
    );
  });

  it("computes local calendar YYYY-MM-DD in the restaurant timezone", () => {
    // 2026-12-08 14:30 UTC is already 2026-12-09 01:30 AEDT in Melbourne, still 2026-12-08 in UTC.
    const utcMiddayPlus = Date.UTC(2026, 11, 8, 14, 30, 0);
    expect(todayYmdInTimezone("Australia/Melbourne", utcMiddayPlus)).toBe("2026-12-09");
    expect(todayYmdInTimezone("UTC", utcMiddayPlus)).toBe("2026-12-08");
  });

  it("rejects exact closing time inside opening hours and computes symmetric overlap bounds", () => {
    const hours = [
      {
        id: "h",
        restaurant_id: "r",
        day_of_week: 2,
        is_closed: false,
        open_time: "17:00",
        close_time: "22:00",
        second_open_time: null,
        second_close_time: null,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ];
    const atClose = zonedDateTimeToUtc("2026-12-08T22:00", "Australia/Melbourne");
    expect(isWithinOpeningHours(atClose, "Australia/Melbourne", hours)).toBe(false);

    const bounds = getOverlapWindowBounds("2026-12-08T08:00:00.000Z", 90);
    expect(bounds.windowStart).toBe("2026-12-08T06:30:00.000Z");
    expect(bounds.slotEnd).toBe("2026-12-08T09:30:00.000Z");
  });

  it("treats missing or empty opening_hours days as closed in getClosedDays", () => {
    const partialHours = [
      {
        id: "h5",
        restaurant_id: "r",
        day_of_week: 5,
        is_closed: false,
        open_time: "17:00",
        close_time: "22:00",
        second_open_time: null,
        second_close_time: null,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "h6",
        restaurant_id: "r",
        day_of_week: 6,
        is_closed: false,
        open_time: null,
        close_time: null,
        second_open_time: null,
        second_close_time: null,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ];
    expect(getClosedDays(partialHours)).toEqual([0, 1, 2, 3, 4, 6]);
  });

  it("sets advanceBookingCutoffMs to end of target day in restaurant timezone", () => {
    const nowMs = new Date("2026-12-08T10:00:00.000Z").getTime(); // 21:00 AEDT Dec 8
    const cutoff = advanceBookingCutoffMs("Australia/Melbourne", 7, nowMs);
    const eveningSlotOnDay7 = new Date(
      zonedDateTimeToUtc("2026-12-15T21:30", "Australia/Melbourne"),
    ).getTime();
    expect(eveningSlotOnDay7).toBeLessThanOrEqual(cutoff);
  });
});

describe("late-night opening hours", () => {
  const row = (day: number, open: string, close: string) => ({
    id: `h${day}`, restaurant_id: "r", day_of_week: day, is_closed: false, open_time: open, close_time: close,
    second_open_time: null, second_close_time: null, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
  });
  const at = (local: string) => zonedDateTimeToUtc(local, "Australia/Melbourne");
  it("is open in the evening when the restaurant closes at midnight", () => {
    const hours = [row(4, "17:00:00", "00:00:00")];
    expect(isWithinOpeningHours(at("2026-12-17T20:00"), "Australia/Melbourne", hours)).toBe(true);
    expect(isWithinOpeningHours(at("2026-12-17T16:30"), "Australia/Melbourne", hours)).toBe(false);
    expect(isWithinOpeningHours(at("2026-12-18T00:00"), "Australia/Melbourne", hours)).toBe(false);
  });
  it("stays open after midnight until a 1 am close, then closes", () => {
    const hours = [row(5, "17:00:00", "01:00:00")];
    expect(isWithinOpeningHours(at("2026-12-19T00:30"), "Australia/Melbourne", hours)).toBe(true);
    expect(isWithinOpeningHours(at("2026-12-19T01:00"), "Australia/Melbourne", hours)).toBe(false);
  });
  it("gives the local time with its offset for the receptionist", () => {
    expect(localIsoWithOffset("Australia/Melbourne", Date.parse("2026-12-17T07:50:00Z"))).toBe("2026-12-17T18:50:00+11:00");
  });
});
