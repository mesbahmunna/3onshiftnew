/** Timings contain identifiers and durations only, never speech or customer details. */
export class PhoneReplyTiming {
  private firstTokenAt: number | null = null;
  private toolMs = 0;

  constructor(private readonly promptAt: number, private readonly requestAt: number) {}

  token(at: number) {
    if (this.firstTokenAt === null) this.firstTokenAt = at;
  }

  tool(startedAt: number, endedAt: number) {
    this.toolMs += Math.max(0, endedAt - startedAt);
  }

  summary(endedAt: number) {
    return {
      queue_ms: Math.max(0, this.requestAt - this.promptAt),
      prompt_to_first_token_ms: this.firstTokenAt === null ? null : Math.max(0, this.firstTokenAt - this.promptAt),
      request_to_first_token_ms: this.firstTokenAt === null ? null : Math.max(0, this.firstTokenAt - this.requestAt),
      tool_ms: this.toolMs,
      reply_ms: Math.max(0, endedAt - this.promptAt),
    };
  }
}