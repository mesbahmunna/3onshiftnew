import { describe, expect, it, vi } from "vitest";
import { checkOrderTime, nextOrderOpening, requireOrderTime } from "./order-timing";
import { zonedDateTimeToUtc, type OpeningHours } from "./restaurant-rules";
import { runReceptionistTool, type ReceptionistData } from "./receptionist-data.server";

const timezone = "Australia/Melbourne";
const restaurant = { timezone, pickup_notice_minutes: 15, pickup_preparation_minutes: 20, delivery_eta_minutes: 40 };
const at = (time: string) => zonedDateTimeToUtc(time, timezone);
const row = (day: number): OpeningHours[number] => ({ id: `h${day}`, restaurant_id: "r", day_of_week: day, is_closed: false, open_time: "11:30:00", close_time: "14:30:00", second_open_time: "17:00:00", second_close_time: "21:00:00", created_at: "", updated_at: "" });
const hours = Array.from({ length: 7 }, (_, day) => row(day));
const now = Date.parse(at("2026-12-18T10:00"));

describe("requested pickup and delivery opening times", () => {
  for (const service of ["pickup", "delivery"] as const) {
    it(`keeps an open requested ${service} time without changing it`, () => {
      const result = checkOrderTime(restaurant, hours, service, "2026-12-18T19:00:00+11:00", now);
      expect(result.available).toBe(true);
      expect(result.requested_at).toBe(at("2026-12-18T19:00"));
    });
    it(`rejects a closed ${service} time and supplies the next opening date and time`, () => {
      const result = checkOrderTime(restaurant, hours, service, "2026-12-18T15:00", now);
      expect(result.available).toBe(false);
      expect(result.next_opening_at).toBe(at("2026-12-18T17:00"));
      expect(result.message).toContain("Friday 18 December 2026");
      expect(result.message).toContain("5:00 pm");
      expect(() => requireOrderTime(restaurant, hours, service, "2026-12-18T15:00", now)).toThrow("closed");
    });
  }
  it("skips a closed day and missing days", () => {
    expect(nextOrderOpening(at("2026-12-18T21:00"), timezone, [row(5), { ...row(6), is_closed: true }, row(1)])).toBe(at("2026-12-21T11:30"));
  });
  it("rejects exact closing time", () => {
    expect(checkOrderTime(restaurant, hours, "pickup", "2026-12-18T14:30", now).next_opening_at).toBe(at("2026-12-18T17:00"));
  });
  it("accepts an overnight service but not its closing boundary", () => {
    const overnight = [{ ...row(5), open_time: "17:00", close_time: "01:00", second_open_time: null, second_close_time: null }];
    expect(checkOrderTime(restaurant, overnight, "delivery", "2026-12-19T00:30", now).available).toBe(true);
    expect(checkOrderTime(restaurant, overnight, "delivery", "2026-12-19T01:00", now).available).toBe(false);
  });
  it("does not invent opening times when no hours are set", () => {
    const result = checkOrderTime(restaurant, [], "pickup", "2026-12-18T19:00", now);
    expect(result.next_opening_at).toBeNull();
    expect(result.message).toContain("contact the restaurant");
  });
  it("checks ASAP after preparation and notice rather than silently scheduling it for reopening", () => {
    const result = checkOrderTime(restaurant, hours, "delivery", null, Date.parse(at("2026-12-18T20:30")));
    expect(result.available).toBe(false);
    expect(result.requested_at).toBe(at("2026-12-18T21:10"));
    expect(result.next_opening_at).toBe(at("2026-12-19T11:30"));
  });
  it("still requires notice for a time during service", () => {
    expect(checkOrderTime(restaurant, hours, "pickup", "2026-12-18T19:05", Date.parse(at("2026-12-18T19:00"))).available).toBe(false);
  });
  it("finds the next local opening across the daylight saving change", () => {
    expect(nextOrderOpening(at("2026-10-03T22:00"), timezone, hours)).toBe("2026-10-04T00:30:00.000Z");
  });
  it("lets the shared receptionist check hours before it has items or customer details", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    try {
      const context = { restaurant: restaurant as ReceptionistData["restaurant"], openingHours: hours, callId: "test" };
      const result = await runReceptionistTool(context, "check_order_time", { order_type: "delivery", requested_at: "2026-12-18T15:00" });
      expect(result.message).toContain("5:00 pm");
      expect(result.message).toContain("closed");
    } finally { vi.restoreAllMocks(); }
  });
});