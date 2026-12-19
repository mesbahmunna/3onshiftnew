import { describe, expect, it, vi } from "vitest";
import { formatMenu, receptionistClockLine, receptionistOrderRules, runReceptionistToolForModel } from "./receptionist-data.server";
import { resolveMenuCode } from "./menu-codes";
import { mergeTurns, missingToolOutputs } from "./live-relay.server";

type Args = Parameters<typeof formatMenu>;
const item = { id: "item-1", name: "Italian pizza", price_cents: 2400, available: true, sold_out: false, dietary_labels: ["vegetarian"], description: "Tomato, basil", allergen_notes: "gluten, milk" };
const group = { id: "group-1", menu_item_id: "item-1", name: "Size", required: true, minimum_choices: 0, maximum_choices: 1 };
const option = (id: string, name: string, delta: number, available = true) => ({ id, option_group_id: "group-1", name, price_delta_cents: delta, available });
const menu = (items: unknown[], groups: unknown[] = [], options: unknown[] = []) => formatMenu(items as Args[0], groups as Args[1], options as Args[2]);

describe("receptionist menu text", () => {
  it("keeps every ID, price, allergen note and choice rule the order tools rely on", () => {
    expect(menu([item], [group], [option("opt-m", "Medium", 0), option("opt-l", "Large", 500, false)])).toBe(
      "Italian pizza [item-1] $24; vegetarian; Tomato, basil; allergens: gluten, milk | Size (choose 1): Medium [opt-m], Large [opt-l] +$5 UNAVAILABLE",
    );
  });

  it("marks sold-out dishes as unavailable", () => {
    expect(menu([{ ...item, sold_out: true, dietary_labels: [], description: "", allergen_notes: "" }])).toBe("Italian pizza [item-1] $24; UNAVAILABLE");
  });
});

describe("lower-cost instructions", () => {
  const itemId = "3fa9c1d2-0000-4000-8000-000000000001";
  const optionId = "77aa00bb-2222-4000-8000-000000000003";

  it("writes short codes instead of full IDs, and each code leads back to its own ID", () => {
    const text = menu([{ ...item, id: itemId }], [{ ...group, menu_item_id: itemId }], [option(optionId, "Medium", 0)]);
    expect(text).toContain("Italian pizza [3fa9c1] $24");
    expect(text).toContain("Medium [77aa00]");
    expect(text).not.toContain(itemId);
    expect(text).toContain("Tomato, basil; allergens: gluten, milk");
    expect(resolveMenuCode("3fa9c1", [itemId])).toBe(itemId);
    expect(resolveMenuCode("77aa00", [optionId])).toBe(optionId);
  });

  it("keeps the clock out of the order rules, so they read the same at any time", () => {
    const rules = receptionistOrderRules({ sms_order_confirmation_enabled: false, phone_number: null });
    expect(rules).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(rules).toContain("last line of these instructions");
  });

  it("gives the time in whole minutes with the tool timestamp and offset", () => {
    const at = Date.UTC(2026, 11, 19, 5, 42, 37);
    const line = receptionistClockLine("Australia/Sydney", at);
    expect(line).toContain("Saturday");
    expect(line).toContain("2026-12-19T16:42:00+11:00");
    expect(receptionistClockLine("Australia/Sydney", at + 20_000)).toBe(line);
  });
});

describe("caption merging", () => {
  it("joins word-by-word captions into one message per speaker turn, in order", () => {
    expect(mergeTurns([{ role: "assistant", text: " How" }, { role: "assistant", text: " can I help?" }, { role: "user", text: " I" }, { role: "user", text: " want pizza" }, { role: "assistant", text: " Sure" }])).toEqual([
      { role: "assistant", content: "How can I help?" }, { role: "user", content: "I want pizza" }, { role: "assistant", content: "Sure" },
    ]);
  });
});

describe("refused actions", () => {
  const context = {} as Parameters<typeof runReceptionistToolForModel>[0];

  it("tells the receptionist why an order was refused instead of failing the call", async () => {
    const refuse = async () => { throw new Error("That postcode is outside the restaurant’s delivery area"); };
    expect(await runReceptionistToolForModel(context, "prepare_order", "{}", refuse)).toEqual({ error: "That postcode is outside the restaurant’s delivery area" });
  });

  it("records the refusal reason for call reviews, without customer details", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await runReceptionistToolForModel({ callId: "call-1" } as typeof context, "prepare_order", "{}", async () => { throw new Error("The restaurant is closed right now"); });
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toEqual({ event: "receptionist_tool_refused", call_id: "call-1", tool: "prepare_order", reason: "The restaurant is closed right now" });
    warn.mockRestore();
  });

  it("passes a successful result through unchanged", async () => {
    expect(await runReceptionistToolForModel(context, "prepare_order", "{}", async () => ({ message: "Order prepared." }))).toEqual({ message: "Order prepared." });
  });

  it("closes a tool request that never got a result, so the caller can try again", () => {
    const history = [{ type: "function_call", call_id: "a" }, { type: "function_call_output", call_id: "a" }, { type: "function_call", call_id: "b" }];
    expect(missingToolOutputs(history).map((item) => item.call_id)).toEqual(["b"]);
    expect(missingToolOutputs(history.slice(0, 2))).toEqual([]);
  });
});
