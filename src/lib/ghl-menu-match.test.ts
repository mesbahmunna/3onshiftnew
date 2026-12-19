import { describe, expect, it } from "vitest";
import { resolveGhlOrderItems } from "./ghl-menu-match";

const MENU_ITEMS = [
  { id: "item-1", name: "Margherita Pizza", price_cents: 1800, available: true, sold_out: false },
  { id: "item-2", name: "Pepperoni Pizza", price_cents: 2100, available: true, sold_out: false },
  { id: "item-3", name: "Garlic Bread", price_cents: 850, available: true, sold_out: true },
];

const GROUPS = [
  {
    id: "grp-1",
    menu_item_id: "item-1",
    name: "Size",
    required: true,
    minimum_choices: 1,
    maximum_choices: 1,
  },
  {
    id: "grp-2",
    menu_item_id: "item-1",
    name: "Extras",
    required: false,
    minimum_choices: 0,
    maximum_choices: 2,
  },
];

const OPTIONS = [
  { id: "opt-1", option_group_id: "grp-1", name: "Regular", price_delta_cents: 0, available: true },
  { id: "opt-2", option_group_id: "grp-1", name: "Large", price_delta_cents: 500, available: true },
  {
    id: "opt-3",
    option_group_id: "grp-2",
    name: "Extra Cheese",
    price_delta_cents: 250,
    available: true,
  },
];

describe("resolveGhlOrderItems", () => {
  it("resolves dish and option names case-insensitively", () => {
    const resolved = resolveGhlOrderItems({
      requested: [
        {
          item_name: "margherita pizza",
          quantity: 2,
          option_names: ["large", "extra cheese"],
          notes: "cut into 8",
        },
      ],
      menuItems: MENU_ITEMS,
      groups: GROUPS,
      options: OPTIONS,
    });
    expect(resolved).toEqual([
      {
        menu_item_id: "item-1",
        quantity: 2,
        option_ids: ["opt-2", "opt-3"],
        notes: "cut into 8",
      },
    ]);
  });

  it("refuses ambiguous dish names so the caller clarifies", () => {
    expect(() =>
      resolveGhlOrderItems({
        requested: [{ item_name: "pizza", quantity: 1 }],
        menuItems: MENU_ITEMS,
        groups: GROUPS,
        options: OPTIONS,
      }),
    ).toThrow(/Multiple dishes match/);
  });

  it("refuses sold out items by name", () => {
    expect(() =>
      resolveGhlOrderItems({
        requested: [{ item_name: "Garlic Bread", quantity: 1 }],
        menuItems: MENU_ITEMS,
        groups: GROUPS,
        options: OPTIONS,
      }),
    ).toThrow(/sold out/i);
  });

  it("accepts exact menu_item_id and option_ids", () => {
    const resolved = resolveGhlOrderItems({
      requested: [{ menu_item_id: "item-1", quantity: 1, option_ids: ["opt-1"] }],
      menuItems: MENU_ITEMS,
      groups: GROUPS,
      options: OPTIONS,
    });
    expect(resolved[0]).toMatchObject({ menu_item_id: "item-1", option_ids: ["opt-1"] });
  });
});
