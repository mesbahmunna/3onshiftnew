// Token counts for one AI reply. Identifiers and numbers only: never speech, messages or customer details.
export type ReplyChannel = "phone" | "web_call" | "web_chat";
export type ReplyUsageTag = { channel: ReplyChannel; restaurantId: string };

type RawUsage = {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { cached_tokens?: number } | null;
  output_tokens_details?: { reasoning_tokens?: number } | null;
};

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : 0);

/** Splits a reply's reported tokens into full-price input, discounted (already seen) input, written and thinking tokens. */
export function replyUsage(usage: unknown) {
  if (!usage || typeof usage !== "object") return null;
  const raw = usage as RawUsage;
  if (typeof raw.input_tokens !== "number" || typeof raw.output_tokens !== "number") return null;
  const input = count(raw.input_tokens);
  const cached = Math.min(input, count(raw.input_tokens_details?.cached_tokens));
  const output = count(raw.output_tokens);
  const thinking = Math.min(output, count(raw.output_tokens_details?.reasoning_tokens));
  return { new_input_tokens: input - cached, cached_input_tokens: cached, written_tokens: output - thinking, thinking_tokens: thinking };
}

/** One server log line per reply. A reply that reports no usage is logged as unknown, never as zero. */
export function logReplyUsage(tag: ReplyUsageTag, model: string, usage: unknown): void {
  const counts = replyUsage(usage);
  console.info(JSON.stringify({ event: "ai_reply_usage", channel: tag.channel, restaurant_id: tag.restaurantId, model, ...(counts ?? { usage: "unknown" }) }));
}
