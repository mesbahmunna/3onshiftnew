import { beforeEach, describe, expect, it, vi } from "vitest";
import { phoneModelFor } from "./call-quality";
import { phoneHistoryFor } from "./phone-history.server";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("./openai-direct.server", () => ({ directResponse: request }));

describe("shared voice answering model", () => {
  beforeEach(() => request.mockReset());

  for (const mode of ["premium", "economy"]) {
    it(`sends ${mode} voice answers to mini and retains confirmed tool results`, async () => {
      request.mockImplementation(async function* () {
        yield { type: "response.completed", response: { status: "completed", output: [
          { type: "function_call", name: "confirm_order", arguments: "{}", call_id: "confirm-1" },
        ] } };
      });
      const history = phoneHistoryFor(phoneModelFor(mode));
      history.addUser("Confirm my order");
      const input = {
        instructions: "Keep order and allergy safeguards.", tools: [],
        signal: new AbortController().signal, onDelta: vi.fn(), runId: "voice-test",
      };
      const calls = await history.step(input);
      expect(calls).toEqual([{ name: "confirm_order", arguments: "{}", call_id: "confirm-1" }]);
      history.addToolOutput("confirm-1", JSON.stringify({ orderNumber: "TEST-1", status: "confirmed" }));
      history.completePendingTools();
      await history.step(input);
      expect(request).toHaveBeenLastCalledWith(expect.objectContaining({
        model: "openai/gpt-5.4-mini",
        input: expect.arrayContaining([expect.objectContaining({
          type: "function_call_output", call_id: "confirm-1",
          output: JSON.stringify({ orderNumber: "TEST-1", status: "confirmed" }),
        })]),
      }), expect.objectContaining({ runId: "voice-test" }));
    });
  }
});