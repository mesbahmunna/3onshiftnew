import { describe, expect, it } from "vitest";
import { normaliseAuPhone, parseGooglePlace, parseOpeningHours } from "./places";

describe("normaliseAuPhone", () => {
  it("normalises Australian 0X numbers and +61 numbers", () => {
    expect(normaliseAuPhone("03 9123 4567")).toBe("+61391234567");
    expect(normaliseAuPhone("+61 3 9123 4567")).toBe("+61391234567");
    expect(normaliseAuPhone("")).toBe("");
  });
});

describe("parseOpeningHours", () => {
  it("maps split service periods and closed days", () => {
    const hours = parseOpeningHours([
      { open: { day: 1, hour: 11, minute: 30 }, close: { day: 1, hour: 14, minute: 30 } },
      { open: { day: 1, hour: 17, minute: 0 }, close: { day: 1, hour: 22, minute: 0 } },
    ]);
    expect(hours).toHaveLength(7);
    expect(hours![0]).toMatchObject({
      day_of_week: 0,
      is_closed: true,
      open_time: null,
      close_time: null,
    });
    expect(hours![1]).toMatchObject({
      day_of_week: 1,
      is_closed: false,
      open_time: "11:30",
      close_time: "14:30",
      second_open_time: "17:00",
      second_close_time: "22:00",
    });
  });

  it("handles 24/7 opening hours", () => {
    const hours = parseOpeningHours([{ open: { day: 0, hour: 0, minute: 0 } }]);
    expect(hours).toHaveLength(7);
    expect(
      hours!.every(
        (row) => !row.is_closed && row.open_time === "00:00" && row.close_time === "23:59",
      ),
    ).toBe(true);
  });
});

describe("parseGooglePlace", () => {
  it("extracts Australian address, phone, flags and hours", () => {
    const parsed = parseGooglePlace({
      id: "place_123",
      displayName: { text: "Fiori Cucina" },
      internationalPhoneNumber: "+61 3 9419 1234",
      primaryTypeDisplayName: { text: "Italian Restaurant" },
      editorialSummary: { text: "Handmade pasta and woodfired pizza." },
      takeout: true,
      delivery: false,
      reservable: true,
      addressComponents: [
        { longText: "123", types: ["street_number"] },
        { longText: "Smith Street", types: ["route"] },
        { longText: "Fitzroy", types: ["locality"] },
        { shortText: "VIC", types: ["administrative_area_level_1"] },
        { longText: "3065", types: ["postal_code"] },
      ],
      regularOpeningHours: {
        periods: [
          { open: { day: 2, hour: 12, minute: 0 }, close: { day: 2, hour: 22, minute: 0 } },
        ],
      },
    });

    expect(parsed).toMatchObject({
      placeId: "place_123",
      name: "Fiori Cucina",
      phone: "+61394191234",
      address_line1: "123 Smith Street",
      suburb: "Fitzroy",
      state: "VIC",
      postcode: "3065",
      cuisine_type: "Italian Restaurant",
      description: "Handmade pasta and woodfired pizza.",
      pickup_enabled: true,
      delivery_enabled: false,
      reservations_enabled: true,
    });
    expect(parsed.opening_hours?.[2]).toMatchObject({
      is_closed: false,
      open_time: "12:00",
      close_time: "22:00",
    });
  });
});
