// Standalone OpenAI Responses API and GPT Live API wire types (no external AI gateway SDK required).

export type ResponseInputMessage =
  | { type?: "message"; role: "user"; content: string }
  | { type?: "message"; role: "assistant"; content: Array<{ type: "output_text"; text: string }> }
  | { type: "function_call_output"; call_id: string; output: string }
  | ResponseOutputItem;

export type ResponseFunctionTool = {
  type: "function";
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  strict?: boolean;
};

export type ResponseOutputItem =
  | {
      type: "message";
      id?: string;
      role?: "assistant";
      content: Array<{ type: string; text?: string } & Record<string, unknown>>;
    }
  | {
      type: "reasoning";
      id?: string;
      encrypted_content?: string | null;
      summary?: unknown[];
    }
  | {
      type: "function_call";
      id?: string;
      call_id: string;
      name: string;
      arguments: string;
    };

export type ResponsesResponse = {
  id?: string;
  status: string;
  output: ResponseOutputItem[];
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number } | null;
    output_tokens_details?: { reasoning_tokens?: number } | null;
  } | null;
};

export type ModelResponsesRequest<M extends string = string> = {
  model: M;
  input?: string | ResponseInputMessage[];
  instructions?: string;
  reasoning?: { effort: "none" | "minimal" | "low" | "medium" | "high" };
  include?: string[];
  tools?: ResponseFunctionTool[];
};

export type ResponsesRequest =
  | ModelResponsesRequest<"openai/gpt-6.1-sol">
  | ModelResponsesRequest<"openai/gpt-5.4-mini">;

export type ResponsesResponseByModel = {
  "openai/gpt-6.1-sol": ResponsesResponse;
  "openai/gpt-5.4-mini": ResponsesResponse;
  [model: string]: ResponsesResponse;
};

export type ResponsesEvent<M extends string = string> =
  | { type: "response.output_text.delta"; delta: string }
  | { type: "response.completed"; response: ResponsesResponse & { model?: M } }
  | { type: "response.incomplete"; response?: ResponsesResponse }
  | { type: "response.failed"; response?: ResponsesResponse };

export type LiveCommand<M extends string = string> =
  | { type: "gateway.heartbeat" }
  | { type: "session.close"; event_id: string }
  | { type: "session.instructions.append"; event_id: string; delegation_id: string | null; content: string }
  | { type: "session.commentary.append"; event_id: string; delegation_id: string | null; content: string }
  | { type: string; event_id?: string; model?: M; [key: string]: unknown };

export type LiveEvent<M extends string = string> =
  | {
      type: "gateway.session.created";
      session: { id: string; model?: M };
      transport: { type: "webrtc"; sdp: string };
    }
  | { type: "gateway.heartbeat.ack" }
  | { type: "gateway.session.closing" }
  | { type: "gateway.error"; error?: { message?: string } }
  | { type: "session.closed"; usage?: { seconds?: number } }
  | { type: "session.usage.updated"; usage?: { seconds?: number } }
  | { type: "session.instructions.appended"; client_event_id?: string }
  | { type: "session.commentary.appended"; client_event_id?: string }
  | { type: "error"; error?: { message?: string; client_event_id?: string } }
  | { type: "session.input_transcript.delta"; delta?: string; start_ms?: number; end_ms?: number }
  | { type: "session.output_transcript.delta"; delta?: string; start_ms?: number; end_ms?: number }
  | {
      type: "session.delegation.created";
      delegation?: { id?: string; target?: string };
      offset_ms?: number;
    };
