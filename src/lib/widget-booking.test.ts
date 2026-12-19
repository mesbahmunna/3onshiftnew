import { describe, expect, it } from "vitest";
import {
  buildBookingIcsContent,
  buildGoogleCalendarUrl,
  computeAvailableSlots,
} from "./widget-booking";

describe("computeAvailableSlots", () => {
  const hours = [
    {
      id: "h1",
      restaurant_id: "r1",
      day_of_week: 2, // Tuesday
      is_closed: false,
      open_time: "18:00",
      close_time: "20:00",
      second_open_time: null,
      second_close_time: null,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "h0",
      restaurant_id: "r1",
      day_of_week: 0, // Sunday closed
      is_closed: true,
      open_time: null,
      close_time: null,
      second_open_time: null,
      second_close_time: null,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    },
  ];

  it("returns open slots and subtracts existing booked capacity", () => {
    const nowMs = Date.UTC(2026, 11, 7, 10, 0, 0); // Monday
    const slots = computeAvailableSlots({
      date: "2026-12-08", // Tuesday
      timezone: "Australia/Melbourne",
      openingHours: hours,
      slotMinutes: 60,
      capacity: 10,
      advanceDays: 30,
      existingReservations: [
        { reservation_start: "2026-12-08T07:00:00.000Z", party_size: 4 }, // 18:00 AEDT
      ],
      nowMs,
    });

    expect(slots).toHaveLength(2);
    expect(slots[0]).toMatchObject({ time: "18:00", label: "6:00 PM", remainingCapacity: 6 });
    expect(slots[1]).toMatchObject({ time: "19:00", label: "7:00 PM", remainingCapacity: 10 });
  });

  it("returns no slots on closed days", () => {
    const slots = computeAvailableSlots({
      date: "2026-12-13", // Sunday
      timezone: "Australia/Melbourne",
      openingHours: hours,
      slotMinutes: 60,
      capacity: 10,
      advanceDays: 30,
      existingReservations: [],
      nowMs: Date.UTC(2026, 11, 7, 10, 0, 0),
    });
    expect(slots).toEqual([]);
  });

  it("assigns lunch and dinner periods and filters by partySize", () => {
    const splitHours = [
      {
        ...hours[0]!,
        open_time: "12:00",
        close_time: "19:00",
      },
    ];
    const slots = computeAvailableSlots({
      date: "2026-12-08",
      timezone: "Australia/Melbourne",
      openingHours: splitHours,
      slotMinutes: 60,
      capacity: 10,
      advanceDays: 30,
      existingReservations: [
        { reservation_start: "2026-12-08T01:00:00.000Z", party_size: 7 }, // 12:00 AEDT
      ],
      partySize: 5,
      nowMs: Date.UTC(2026, 11, 7, 10, 0, 0),
    });

    expect(slots.some((s) => s.time === "12:00")).toBe(false);
    expect(slots.find((s) => s.time === "13:00")?.period).toBe("lunch");
    expect(slots.find((s) => s.time === "18:00")?.period).toBe("dinner");
  });

  it("generates Google Calendar and ICS links cleanly", () => {
    const gcal = buildGoogleCalendarUrl({
      restaurantName: "Bistro Roma",
      reservationNumber: "RES-1042",
      reservationStart: "2026-12-08T07:00:00.000Z",
      partySize: 4,
      durationMinutes: 90,
    });
    expect(gcal).toContain("calendar.google.com/calendar/render");
    expect(gcal).toContain("Bistro+Roma");
    expect(gcal).toContain("20261208T070000Z%2F20261208T083000Z");

    const ics = buildBookingIcsContent({
      restaurantName: "Bistro Roma",
      reservationNumber: "RES-1042",
      reservationStart: "2026-12-08T07:00:00.000Z",
      partySize: 4,
      customerName: "Alex Rossi",
    });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("UID:RES-1042@dineline");
    expect(ics).toContain("SUMMARY:Table Reservation · Bistro Roma");
  });
});
