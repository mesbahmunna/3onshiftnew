import { describe, expect, it } from "vitest";
import {
  BOOKING_TOKEN_PATTERN,
  bookingHoursForDate,
  canGuestChangeBooking,
  filterReservations,
  quickRangeBounds,
  staffStatusSources,
  summarizeReservations,
  validateAdvancedBooking,
} from "./reservation-rules";
import { computeAvailableSlots } from "./widget-booking";
import { prepareReservationSchema } from "./voice-tools";

const hours = [
  {
    id: "hours",
    restaurant_id: "restaurant",
    created_at: "",
    updated_at: "",
    day_of_week: 2,
    is_closed: false,
    open_time: "18:00",
    close_time: "22:00",
    second_open_time: null,
    second_close_time: null,
  },
];
const base = {
  start: "2026-12-08T07:00:00Z",
  partySize: 2,
  minPartySize: 2,
  maxPartySize: 8,
  noticeMinutes: 60,
  timezone: "Australia/Melbourne",
  openingHours: hours,
  specialDates: [],
  nowMs: Date.parse("2026-12-08T05:00:00Z"),
};

describe("advanced booking rules", () => {
  it("rejects bookings below the configured minimum party size", () => {
    expect(() => validateAdvancedBooking({ ...base, partySize: 1 })).toThrow("2 to 8 guests");
    expect(() => validateAdvancedBooking(base)).not.toThrow();
  });
  it("requires the configured lead-time notice", () => {
    expect(() =>
      validateAdvancedBooking({ ...base, nowMs: Date.parse("2026-12-08T06:30:00Z") }),
    ).toThrow("60 minutes");
    expect(() =>
      validateAdvancedBooking({ ...base, nowMs: Date.parse("2026-12-08T06:00:00Z") }),
    ).not.toThrow();
  });
  it("closes a holiday even when the normal weekday is open", () => {
    expect(() =>
      validateAdvancedBooking({
        ...base,
        specialDates: [{ date: "2026-12-08", is_closed: true, open_time: null, close_time: null }],
      }),
    ).toThrow("outside booking hours");
  });
  it("opens a special date outside the normal weekly hours", () => {
    expect(() =>
      validateAdvancedBooking({
        ...base,
        start: "2026-12-08T01:00:00Z",
        nowMs: Date.parse("2026-12-07T20:00:00Z"),
        specialDates: [
          { date: "2026-12-08", is_closed: false, open_time: "12:00", close_time: "15:00" },
        ],
      }),
    ).not.toThrow();
    const override = bookingHoursForDate("2026-12-08", hours, [
      { date: "2026-12-08", is_closed: false, open_time: "12:00", close_time: "15:00" },
    ]);
    expect(override.find((row) => row.day_of_week === 2)?.open_time).toBe("12:00");
  });
  it("excludes closing time from booking starts", () => {
    expect(() => validateAdvancedBooking({ ...base, start: "2026-12-08T11:00:00Z" })).toThrow(
      "outside booking hours",
    );
  });
  it("supports zero notice while still excluding times in the past", () => {
    const slots = computeAvailableSlots({
      date: "2026-12-08",
      timezone: base.timezone,
      openingHours: hours,
      slotMinutes: 60,
      capacity: 10,
      advanceDays: 30,
      existingReservations: [],
      noticeMinutes: 0,
      nowMs: Date.parse("2026-12-08T06:59:00Z"),
    });
    expect(slots[0]?.time).toBe("18:00");
  });
  it("uses seating capacity to remove slots that cannot hold the party", () => {
    const slots = computeAvailableSlots({
      date: "2026-12-08",
      timezone: base.timezone,
      openingHours: hours,
      slotMinutes: 60,
      capacity: 4,
      advanceDays: 30,
      existingReservations: [{ reservation_start: base.start, party_size: 3 }],
      partySize: 2,
      nowMs: base.nowMs,
    });
    expect(slots.some((slot) => slot.time === "18:00")).toBe(false);
    expect(slots.some((slot) => slot.time === "19:00")).toBe(true);
  });
  it("preserves guest email and custom question answers in voice booking input", () => {
    const result = prepareReservationSchema.parse({
      customer_name: "Test Guest",
      customer_phone: "0412345678",
      customer_email: "guest@example.com",
      custom_answer: "Birthday",
      reservation_start: base.start,
      party_size: 2,
    });
    expect(result.customer_email).toBe("guest@example.com");
    expect(result.custom_answer).toBe("Birthday");
    expect(() =>
      prepareReservationSchema.parse({ ...result, customer_email: "not-an-email" }),
    ).toThrow();
  });
  it("allows pending and confirmed guests to change before the cutoff", () => {
    for (const status of ["pending", "confirmed"])
      expect(
        canGuestChangeBooking({
          enabled: true,
          status,
          start: base.start,
          noticeMinutes: 60,
          nowMs: base.nowMs,
        }),
      ).toBe(true);
  });
  it("refuses rejected, cancelled and completed guest changes", () => {
    for (const status of ["rejected", "cancelled", "completed"])
      expect(
        canGuestChangeBooking({
          enabled: true,
          status,
          start: base.start,
          noticeMinutes: 60,
          nowMs: base.nowMs,
        }),
      ).toBe(false);
  });
  it("closes self-service at the configured cutoff or when disabled", () => {
    expect(
      canGuestChangeBooking({
        enabled: true,
        status: "confirmed",
        start: base.start,
        noticeMinutes: 60,
        nowMs: Date.parse("2026-12-08T06:00:00Z"),
      }),
    ).toBe(false);
    expect(
      canGuestChangeBooking({
        enabled: false,
        status: "confirmed",
        start: base.start,
        noticeMinutes: 0,
        nowMs: base.nowMs,
      }),
    ).toBe(false);
  });
  it("lets staff move a booking only along approve, arrive, complete or cancel", () => {
    expect(staffStatusSources("confirmed")).toEqual(["pending"]);
    expect(staffStatusSources("rejected")).toEqual(["pending"]);
    expect(staffStatusSources("arrived")).toEqual(["confirmed"]);
    expect(staffStatusSources("completed")).toEqual(["arrived"]);
    expect(staffStatusSources("cancelled")).toEqual(["pending", "confirmed", "arrived"]);
  });
  it("never lets staff revive a cancelled, rejected or completed booking", () => {
    for (const next of ["confirmed", "arrived", "completed", "cancelled", "rejected", "pending"])
      for (const closed of ["cancelled", "rejected", "completed"])
        expect(staffStatusSources(next)).not.toContain(closed);
    expect(staffStatusSources("pending")).toEqual([]);
  });

  it("computes quick range bounds and filters/summarizes reservations", () => {
    expect(quickRangeBounds("today", "2026-12-22")).toEqual({
      fromDate: "2026-12-22",
      toDate: "2026-12-22",
    });
    expect(quickRangeBounds("this_month", "2026-12-22")).toEqual({
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
    });
    expect(quickRangeBounds("next_7", "2026-12-22")).toEqual({
      fromDate: "2026-12-22",
      toDate: "2026-12-29",
    });

    const sample = [
      {
        reservation_start: "2026-12-24T01:00:00Z",
        party_size: 4,
        status: "confirmed",
        customer_name: "Daniel",
        customer_phone: "0410920410",
        customer_email: "d@example.com",
        reservation_number: "RES-512",
        notes: "",
      },
      {
        reservation_start: "2026-12-25T01:00:00Z",
        party_size: 7,
        status: "cancelled",
        customer_name: "Emmanuel",
        customer_phone: "0421523197",
        customer_email: "e@example.com",
        reservation_number: "RES-511",
        notes: "double pram",
      },
      {
        reservation_start: "2026-12-26T01:00:00Z",
        party_size: 2,
        status: "pending",
        customer_name: "Sam",
        customer_phone: "0400000000",
        customer_email: "",
        reservation_number: "RES-510",
        notes: "",
      },
    ];

    const dec24 = filterReservations(
      sample,
      { fromDate: "", toDate: "", specificDate: "2026-12-24", status: "all" },
      "Australia/Melbourne",
    );
    expect(dec24.map((r) => r.reservation_number)).toEqual(["RES-512"]);

    const summary = summarizeReservations(sample);
    expect(summary).toEqual({
      totalBookings: 3,
      totalGuests: 13,
      pending: 1,
      cancelled: 1,
      rejected: 0,
    });
  });

  it("validates both compact 22-char and legacy 64-char hex booking tokens", () => {
    expect(BOOKING_TOKEN_PATTERN.test("32q8UHw6VOgpZaHwNWI62A")).toBe(true);
    expect(
      BOOKING_TOKEN_PATTERN.test(
        "235be84c4fc6d9ef4d18334a2a3641adc23ca55c8b1e4e8d88ec176fd56f5ba2",
      ),
    ).toBe(true);
    expect(BOOKING_TOKEN_PATTERN.test("4d45486349d18a2595f88afe1a6f95a9014735a090c8238a9170")).toBe(
      false,
    );
  });
});
