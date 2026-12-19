import { describe, expect, it } from "vitest";
import { isWithinOpeningHours, prepareOrderSchema } from "./voice-tools";
import type { Database } from "@/integrations/supabase/types";

type Hours = Database["public"]["Tables"]["opening_hours"]["Row"][];
const baseHours: Hours = Array.from({ length: 7 }, (_, day) => ({
  id: `00000000-0000-0000-0000-00000000000${day}`,
  restaurant_id: "00000000-0000-0000-0000-000000000009",
  day_of_week: day,
  is_closed: false,
  open_time: "11:30:00",
  close_time: "14:30:00",
  second_open_time: "17:00:00",
  second_close_time: "21:00:00",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
}));

describe("restaurant opening hours", () => {
  it("accepts a time inside the second service period in the restaurant timezone", () => {
    // 2026-12-07 19:00 in Melbourne = 08:00 UTC during daylight saving.
    expect(isWithinOpeningHours("2026-12-07T08:00:00.000Z", "Australia/Melbourne", baseHours)).toBe(true);
  });

  it("rejects a time between lunch and dinner service", () => {
    // 2026-12-07 15:30 in Melbourne = 04:30 UTC during daylight saving.
    expect(isWithinOpeningHours("2026-12-07T04:30:00.000Z", "Australia/Melbourne", baseHours)).toBe(false);
  });

  it("rejects a closed day", () => {
    const hours = baseHours.map((row) => row.day_of_week === 1 ? { ...row, is_closed: true } : row);
    expect(isWithinOpeningHours("2026-12-07T08:00:00.000Z", "Australia/Melbourne", hours)).toBe(false);
  });
});

describe("AI order input", () => {
  it("requires at least one item and a supported service type", () => {
    const input = {
      order_type: "pickup", customer_name: "Alex", customer_phone: "+61400000000",
      requested_at: null, delivery_address: "", delivery_suburb: "", delivery_postcode: "", notes: "", items: [],
    };
    expect(prepareOrderSchema.safeParse(input).success).toBe(false);
    expect(prepareOrderSchema.safeParse({ ...input, order_type: "dine-in", items: [{ menu_item_id: crypto.randomUUID(), quantity: 1, option_ids: [], notes: "" }] }).success).toBe(false);
  });
});

describe("order times from the receptionist", () => {
  it("accepts a time written with the restaurant's UTC offset", () => {
    const order = { order_type: "pickup", customer_name: "Kapil", customer_phone: "0434601714", items: [{ menu_item_id: "3f2a1c9e-8b7d-4e6f-9a1b-2c3d4e5f6a7b", quantity: 1 }] };
    expect(prepareOrderSchema.safeParse({ ...order, requested_at: "2026-12-17T20:00:00+11:00" }).success).toBe(true);
    expect(prepareOrderSchema.safeParse({ ...order, requested_at: "2026-12-17T20:00" }).success).toBe(true);
    expect(prepareOrderSchema.safeParse({ ...order, requested_at: null }).success).toBe(true);
  });
});
