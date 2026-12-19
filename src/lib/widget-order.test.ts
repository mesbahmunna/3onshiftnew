import { describe, expect, it } from "vitest";
import { buildOrderSnapshots } from "./widget-order";

describe("buildOrderSnapshots", () => {
  const menuItems = [
    { id: "m1", name: "Margherita", price_cents: 2000, available: true, sold_out: false },
    { id: "m2", name: "Sold Out Dish", price_cents: 1500, available: true, sold_out: true },
  ];
  const groups = [
    {
      id: "g1",
      menu_item_id: "m1",
      name: "Size",
      required: true,
      minimum_choices: 1,
      maximum_choices: 1,
    },
  ];
  const options = [
    { id: "o1", option_group_id: "g1", name: "Regular", price_delta_cents: 0, available: true },
    { id: "o2", option_group_id: "g1", name: "Large", price_delta_cents: 500, available: true },
  ];

  it("computes item totals including option price deltas", () => {
    const res = buildOrderSnapshots({
      requested: [{ menu_item_id: "m1", quantity: 2, option_ids: ["o2"], notes: "Extra basil" }],
      menuItems,
      groups,
      options,
    });
    expect(res.subtotalCents).toBe(5000);
    expect(res.items[0]).toMatchObject({
      name: "Margherita",
      unit_price_cents: 2500,
      line_total_cents: 5000,
      notes: "Extra basil",
    });
  });

  it("rejects sold out items and missing required option groups", () => {
    expect(() =>
      buildOrderSnapshots({
        requested: [{ menu_item_id: "m2", quantity: 1 }],
        menuItems,
        groups,
        options,
      }),
    ).toThrow("unavailable");

    expect(() =>
      buildOrderSnapshots({
        requested: [{ menu_item_id: "m1", quantity: 1 }],
        menuItems,
        groups,
        options,
      }),
    ).toThrow("Please choose Size");
  });
});
