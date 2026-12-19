import { describe, expect, it } from "vitest";
import { PhoneReplyTiming } from "./phone-latency";

describe("phone reply timing", () => {
  it("separates queue, first streamed token, tool work and total time", () => {
    const timing = new PhoneReplyTiming(1000, 1200);
    timing.token(1500);
    timing.token(1700);
    timing.tool(1800, 1900);
    timing.tool(2000, 2300);
    expect(timing.summary(2500)).toEqual({ queue_ms: 200, prompt_to_first_token_ms: 500, request_to_first_token_ms: 300, tool_ms: 400, reply_ms: 1500 });
  });

  it("leaves first-token latency unknown when no speech text was produced", () => {
    const timing = new PhoneReplyTiming(1000, 1000);
    expect(timing.summary(1600).prompt_to_first_token_ms).toBeNull();
    expect(timing.summary(1600).request_to_first_token_ms).toBeNull();
  });
});