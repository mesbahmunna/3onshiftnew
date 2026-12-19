import { describe, expect, it } from "vitest";
import { expandOrderCodes, menuCodes, orderUsesCodes, resolveMenuCode } from "./menu-codes";

const a = "3fa9c1d2-0000-4000-8000-000000000001";
const b = "3fa9c1d2-1111-4000-8000-000000000002";
const c = "77aa00bb-2222-4000-8000-000000000003";

describe("short menu codes", () => {
  it("uses 6 characters when that is enough to tell every ID apart", () => {
    expect(menuCodes([a, c]).get(a)).toBe("3fa9c1");
    expect(menuCodes([a, c]).get(c)).toBe("77aa00");
  });

  it("lengthens every code until no two IDs share one", () => {
    const codes = menuCodes([a, b, c]);
    expect(codes.get(a)).toBe("3fa9c1d20");
    expect(codes.get(b)).toBe("3fa9c1d21");
    expect(new Set(codes.values()).size).toBe(3);
  });

  it("converts a code back to its full ID and still accepts the full ID", () => {
    expect(resolveMenuCode("77aa00", [a, b, c])).toBe(c);
    expect(resolveMenuCode(c, [a, b, c])).toBe(c);
    expect(resolveMenuCode("3FA9C1D21", [a, b, c])).toBe(b);
  });

  it("never guesses: an unknown, too-short or shared code matches nothing", () => {
    expect(resolveMenuCode("3fa9c1", [a, b, c])).toBeUndefined();
    expect(resolveMenuCode("77aa", [a, b, c])).toBeUndefined();
    expect(resolveMenuCode("abcdef", [a, b, c])).toBeUndefined();
    expect(resolveMenuCode("margherita", [a, b, c])).toBeUndefined();
  });

  it("expands an order's dish and choice codes, leaving everything else untouched", () => {
    const order = { order_type: "pickup", items: [{ menu_item_id: "77aa00", quantity: 2, option_ids: ["3fa9c1d20", b], notes: "no onion" }] };
    expect(orderUsesCodes(order)).toBe(true);
    expect(expandOrderCodes(order, [c], [a, b])).toEqual({ order_type: "pickup", items: [{ menu_item_id: c, quantity: 2, option_ids: [a, b], notes: "no onion" }] });
    expect(orderUsesCodes({ items: [{ menu_item_id: c, option_ids: [a] }] })).toBe(false);
  });

  it("refuses a code that is not on the menu, naming it", () => {
    expect(() => expandOrderCodes({ items: [{ menu_item_id: "abcdef", option_ids: [] }] }, [c], [a])).toThrow("No menu item has the ID abcdef");
    expect(() => expandOrderCodes({ items: [{ menu_item_id: c, option_ids: ["abcdef"] }] }, [c], [a])).toThrow("No menu option has the ID abcdef");
  });
});
