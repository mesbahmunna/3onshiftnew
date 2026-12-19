import { describe, expect, it } from "vitest";
import { replyUsage } from "./ai-usage";

describe("AI reply token counts", () => {
  it("separates full-price, discounted, written and thinking tokens", () => {
    expect(replyUsage({ input_tokens: 9000, input_tokens_details: { cached_tokens: 8200 }, output_tokens: 150, output_tokens_details: { reasoning_tokens: 40 } }))
      .toEqual({ new_input_tokens: 800, cached_input_tokens: 8200, written_tokens: 110, thinking_tokens: 40 });
  });

  it("counts everything at full price when nothing was discounted", () => {
    expect(replyUsage({ input_tokens: 500, output_tokens: 20 })).toEqual({ new_input_tokens: 500, cached_input_tokens: 0, written_tokens: 20, thinking_tokens: 0 });
  });

  it("reports missing usage as unknown rather than zero", () => {
    expect(replyUsage(undefined)).toBeNull();
    expect(replyUsage({})).toBeNull();
  });
});
