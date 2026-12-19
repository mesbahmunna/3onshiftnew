import type { ResponsesRequest } from "./ai-types";
import { directResponse as streamResponse } from "./openai-direct.server";
import { logReplyUsage, type ReplyUsageTag } from "./ai-usage";
import { ECONOMY_CALL_MODEL, PREMIUM_CALL_MODEL, type PhoneCallModel } from "./call-quality";

type PremiumRequest = Extract<ResponsesRequest, { model: typeof PREMIUM_CALL_MODEL }>;
type EconomyRequest = Extract<ResponsesRequest, { model: typeof ECONOMY_CALL_MODEL }>;
type PremiumMessage = Exclude<PremiumRequest["input"], string | undefined>[number];
type EconomyMessage = Exclude<EconomyRequest["input"], string | undefined>[number];

export type PhoneToolCall = { name: string; arguments: string; call_id: string };
type StepInput = {
  runId?: string;
  metadata?: Record<string, string>;
  onAnswer?: (answer: string) => void;
  strictOutput?: boolean;
  instructions: string;
  tools: NonNullable<PremiumRequest["tools"]> & NonNullable<EconomyRequest["tools"]>;
  signal: AbortSignal;
  onDelta: (delta: string) => void;
};

/** One call's conversation for its model. Append-only, so earlier text keeps the cached price. */
export type PhoneHistory = {
  addUser(text: string): void;
  addAssistant(text: string): void;
  addToolOutput(callId: string, output: string): void;
  completePendingTools(): void;
  /** Streams one model reply, keeps what it produced and returns the tools it asked for. */
  step(input: StepInput): Promise<PhoneToolCall[]>;
};

function pendingOutputs(messages: ReadonlyArray<{ type?: string | undefined; call_id?: string | null | undefined }>) {
  const answered = new Set(messages.filter((m) => m.type === "function_call_output").map((m) => m.call_id));
  return messages.filter((m) => m.type === "function_call" && m.call_id && !answered.has(m.call_id))
    .map((m) => ({ type: "function_call_output" as const, call_id: m.call_id!, output: JSON.stringify({ error: "This action did not finish. Nothing was saved by it." }) }));
}

// The two builders are the same steps typed for their own model: a reply's items are only valid as input to the model that wrote them.
function premiumHistory(tag?: ReplyUsageTag): PhoneHistory {
  const messages: PremiumMessage[] = [];
  return {
    addUser: (text) => void messages.push({ role: "user", content: text }),
    addAssistant: (text) =>
      void messages.push({ role: "assistant", content: [{ type: "output_text", text }] }),
    addToolOutput: (callId, output) =>
      void messages.push({ type: "function_call_output", call_id: callId, output }),
    completePendingTools: () => void messages.push(...pendingOutputs(messages)),
    async step({ instructions, tools, signal, onDelta, onAnswer, runId, metadata, strictOutput }) {
      const stream = await streamResponse(
        {
          model: PREMIUM_CALL_MODEL,
          input: messages,
          instructions,
          reasoning: { effort: "low" },
          include: ["reasoning.encrypted_content"],
          tools,
        },
        { signal, maxRetries: 0, ...(runId ? { runId } : {}), ...(metadata ? { metadata } : {}), ...(tag ? { cacheKey: tag.restaurantId } : {}) },
      );
      let completed;
      let incomplete = false;
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") onDelta(event.delta);
        else if (event.type === "response.completed") completed = event.response;
        else if (event.type === "response.incomplete") incomplete = true;
      }
      signal.throwIfAborted();
      if (incomplete || !completed || completed.status !== "completed")
        throw new Error("The reply did not complete");
      if (tag) logReplyUsage(tag, PREMIUM_CALL_MODEL, completed.usage);
      const answer = completed.output.flatMap((item) => item.type === "message"
        ? item.content.flatMap((part) => part.type === "output_text" ? [part.text] : []) : []).join("\n");
      onAnswer?.(answer);
      const calls: PhoneToolCall[] = [];
      for (const item of completed.output) {
        if (strictOutput && item.type !== "message" && item.type !== "reasoning" && item.type !== "function_call")
          throw new Error("Unsupported backend output");
        if (item.type === "message" || item.type === "reasoning" || item.type === "function_call")
          messages.push(item);
        if (item.type === "function_call")
          calls.push({ name: item.name, arguments: item.arguments, call_id: item.call_id });
      }
      return calls;
    },
  };
}

function economyHistory(tag?: ReplyUsageTag): PhoneHistory {
  const messages: EconomyMessage[] = [];
  return {
    addUser: (text) => void messages.push({ role: "user", content: text }),
    addAssistant: (text) =>
      void messages.push({ role: "assistant", content: [{ type: "output_text", text }] }),
    addToolOutput: (callId, output) =>
      void messages.push({ type: "function_call_output", call_id: callId, output }),
    completePendingTools: () => void messages.push(...pendingOutputs(messages)),
    async step({ instructions, tools, signal, onDelta, onAnswer, runId, metadata, strictOutput }) {
      const stream = await streamResponse(
        {
          model: ECONOMY_CALL_MODEL,
          input: messages,
          instructions,
          reasoning: { effort: "low" },
          include: ["reasoning.encrypted_content"],
          tools,
        },
        { signal, maxRetries: 0, ...(runId ? { runId } : {}), ...(metadata ? { metadata } : {}), ...(tag ? { cacheKey: tag.restaurantId } : {}) },
      );
      let completed;
      let incomplete = false;
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") onDelta(event.delta);
        else if (event.type === "response.completed") completed = event.response;
        else if (event.type === "response.incomplete") incomplete = true;
      }
      signal.throwIfAborted();
      if (incomplete || !completed || completed.status !== "completed")
        throw new Error("The reply did not complete");
      if (tag) logReplyUsage(tag, ECONOMY_CALL_MODEL, completed.usage);
      const answer = completed.output.flatMap((item) => item.type === "message"
        ? item.content.flatMap((part) => part.type === "output_text" ? [part.text] : []) : []).join("\n");
      onAnswer?.(answer);
      const calls: PhoneToolCall[] = [];
      for (const item of completed.output) {
        if (strictOutput && item.type !== "message" && item.type !== "reasoning" && item.type !== "function_call")
          throw new Error("Unsupported backend output");
        if (item.type === "message" || item.type === "reasoning" || item.type === "function_call")
          messages.push(item);
        if (item.type === "function_call")
          calls.push({ name: item.name, arguments: item.arguments, call_id: item.call_id });
      }
      return calls;
    },
  };
}

/** The tag names the channel and restaurant for the token log and keeps one restaurant's replies on the same discounted text. */
export function phoneHistoryFor(model: PhoneCallModel, tag?: ReplyUsageTag): PhoneHistory {
  return model === ECONOMY_CALL_MODEL ? economyHistory(tag) : premiumHistory(tag);
}
