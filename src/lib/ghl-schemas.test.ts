import { describe, expect, it } from "vitest";
import {
  ghlAvailabilitySchema,
  ghlCallLogSchema,
  ghlCallbackSchema,
  ghlOrderSchema,
  ghlReservationSchema,
  hasExplicitGhlChannel,
} from "./ghl-schemas";

describe("GHL Custom Action Zod schemas", () => {
  it("handles blank and null optional template variables in order payloads", () => {
    const parsed = ghlOrderSchema.parse({
      order_type: "pickup",
      customer_name: "Sam",
      customer_phone: "0412345678",
      requested_at: "",
      delivery_address: null,
      notes: null,
      call_id: "",
      channel: "web-chat",
      items: [
        {
          menu_item_id: "",
          item_name: "Margherita Pizza",
          quantity: "",
          option_ids: [""],
          option_names: ["Large", ""],
          notes: null,
        },
      ],
    });

    expect(parsed.channel).toBe("web_chat");
    expect(parsed.requested_at).toBeNull();
    expect(parsed.call_id).toBeUndefined();
    expect(parsed.items[0]).toEqual({
      menu_item_id: undefined,
      item_name: "Margherita Pizza",
      quantity: 1,
      option_ids: undefined,
      option_names: ["Large"],
      notes: undefined,
    });
  });

  it("normalises channel aliases and detects explicit channel", () => {
    expect(hasExplicitGhlChannel({ channel: "" })).toBe(false);
    expect(hasExplicitGhlChannel({ channel: "web_call" })).toBe(true);

    expect(
      ghlCallbackSchema.parse({
        customer_phone: "0412345678",
        reason: "Event inquiry",
        channel: "Web Call",
      }).channel,
    ).toBe("web_call");

    expect(
      ghlCallbackSchema.parse({
        customer_phone: "0412345678",
        reason: "Event inquiry",
        channel: "",
      }).channel,
    ).toBe("phone");
  });

  it("handles empty strings cleanly in availability, reservation, and call-log", () => {
    expect(
      ghlAvailabilitySchema.parse({
        mode: "reservation",
        date: "2026-12-25",
        party_size: "",
        seating_area_id: "",
      }),
    ).toEqual({
      mode: "reservation",
      date: "2026-12-25",
      party_size: 2,
      seating_area_id: undefined,
    });

    expect(
      ghlAvailabilitySchema.parse({
        mode: "",
        order_type: "",
        requested_at: "",
        date: "",
        party_size: 0,
      }),
    ).toEqual({
      mode: "order",
      order_type: "pickup",
      requested_at: null,
    });

    expect(
      ghlAvailabilitySchema.parse({
        mode: "",
        order_type: "",
        requested_at: "",
        date: "2026-12-25",
        party_size: 0,
      }),
    ).toEqual({
      mode: "reservation",
      date: "2026-12-25",
      party_size: 2,
      seating_area_id: undefined,
    });

    expect(
      ghlReservationSchema.parse({
        customer_name: "Sam",
        customer_phone: "0412345678",
        reservation_start: "2026-12-25T19:00:00+11:00",
        party_size: "4",
        customer_email: null,
        seating_area_id: "",
        channel: "web-call",
      }),
    ).toMatchObject({
      party_size: 4,
      customer_email: "",
      seating_area_id: null,
      channel: "web_call",
    });

    expect(
      ghlCallLogSchema.parse({
        call_id: "call_abc",
        customer_phone: null,
        transcript: null,
        summary: null,
        recording_url: "",
        outcome: "",
        usage_seconds: "",
        started_at: "",
        ended_at: null,
      }),
    ).toMatchObject({
      call_id: "call_abc",
      customer_phone: undefined,
      recording_url: undefined,
      outcome: "completed",
      usage_seconds: 0,
      started_at: undefined,
      ended_at: undefined,
      channel: "phone",
    });

    expect(
      ghlCallLogSchema.parse({
        call_id: "call_rec",
        transcript: "Hello",
        recording_url: "https://cdn.example.com/call.mp3",
      }).recording_url,
    ).toBe("https://cdn.example.com/call.mp3");

    expect(() =>
      ghlCallLogSchema.parse({
        call_id: "call_bad_rec",
        recording_url: "http://cdn.example.com/call.mp3",
      }),
    ).toThrow("recording_url must start with https://");
  });

  it("accepts ASAP strings and JSON-stringified items/comma-separated options from GHL cURL fields", () => {
    const order = ghlOrderSchema.parse({
      order_type: "pickup",
      customer_name: "Sam",
      customer_phone: "0412345678",
      requested_at: "ASAP",
      channel: "phone",
      items: JSON.stringify([
        {
          item_name: "Margherita Pizza",
          quantity: 2,
          option_names: "Large, Extra Cheese",
          notes: "null",
        },
      ]),
    });

    expect(order.requested_at).toBeNull();
    expect(order.items).toEqual([
      {
        menu_item_id: undefined,
        item_name: "Margherita Pizza",
        quantity: 2,
        option_ids: undefined,
        option_names: ["Large", "Extra Cheese"],
        notes: undefined,
      },
    ]);
  });
});
