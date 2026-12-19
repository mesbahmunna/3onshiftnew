// Direct provider calls only. The project key never leaves the server.
import type { ModelResponsesRequest, ResponsesEvent, LiveCommand, LiveEvent } from "./ai-types";

type Model = "openai/gpt-live-1.1";
type Event = LiveEvent<Model>;
export function openAiHeaders(): Record<string, string> {
  const key = process.env["OPENAI_API_KEY"]?.trim();
  if (!key) throw new Error("The OpenAI connection is not configured");
  return { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}
export function directModel(model: string): string {
  if (!model.startsWith("openai/")) throw new Error("An OpenAI model is required");
  return model.slice(7);
}
export async function* directResponse<M extends string>(body: ModelResponsesRequest<M>, options: { signal?: AbortSignal; maxRetries?: number; runId?: string; metadata?: Record<string, string>; cacheKey?: string } = {}): AsyncGenerator<ResponsesEvent<M>> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: openAiHeaders(), signal: options.signal ?? null,
    // The cache key keeps one restaurant's replies together, so its menu and rules are found already seen more often.
    body: JSON.stringify({ ...body, model: directModel(body.model), stream: true, store: false, ...(options.cacheKey ? { prompt_cache_key: options.cacheKey } : {}) }),
  });
  if (!response.ok || !response.body) throw new Error(`OpenAI reply failed (${response.status})`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    while (true) {
      const chunk = await reader.read();
      pending += decoder.decode(chunk.value, { stream: !chunk.done });
      let boundary: RegExpExecArray | null;
      while ((boundary = /\r?\n\r?\n/.exec(pending))) {
        const block = pending.slice(0, boundary.index); pending = pending.slice(boundary.index + boundary[0].length);
        const data = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
        if (!data || data === "[DONE]") continue;
        const event = JSON.parse(data);
        if (event.type === "error" || event.type === "response.failed") throw new Error("OpenAI could not complete the reply");
        yield event as ResponsesEvent<M>;
      }
      if (chunk.done) break;
    }
  } finally { await reader.cancel(); reader.releaseLock(); }
}

type Socket = { send(data: string): void; close(): void; onMessage(fn: (data: string) => void): void; onEnd(fn: () => void): void };
async function attach(id: string, signal: AbortSignal): Promise<Socket> {
  const address = `https://api.openai.com/v1/live/sessions/${encodeURIComponent(id)}/attach`;
  if ("WebSocketPair" in globalThis) {
    const response = await fetch(address, { headers: { ...openAiHeaders(), Upgrade: "websocket" }, signal });
    const ws = (response as Response & { webSocket?: WebSocket & { accept(): void } }).webSocket;
    if (!ws) throw new Error(`OpenAI voice connection failed (${response.status})`);
    ws.accept();
    return { send: (data) => ws.send(data), close: () => ws.close(), onMessage: (fn) => ws.addEventListener("message", (e) => fn(String(e.data))), onEnd: (fn) => { ws.addEventListener("close", fn); ws.addEventListener("error", fn); } };
  }
  const { WebSocket } = await import("ws");
  const ws = new WebSocket(address.replace("https:", "wss:"), { headers: openAiHeaders(), handshakeTimeout: 10000 });
  await new Promise<void>((resolve, reject) => {
    const abort = () => { ws.terminate(); reject(new Error("OpenAI voice startup cancelled")); };
    signal.addEventListener("abort", abort, { once: true });
    ws.once("open", () => { signal.removeEventListener("abort", abort); resolve(); });
    ws.once("error", () => { signal.removeEventListener("abort", abort); reject(new Error("OpenAI voice connection failed")); });
    if (signal.aborted) abort();
  });
  return { send: (data) => ws.send(data), close: () => ws.close(), onMessage: (fn) => ws.on("message", (data) => fn(String(data))), onEnd: (fn) => { ws.on("close", fn); ws.on("error", fn); } };
}
export async function connectDirectLive(payload: { session: { model: Model; [key: string]: unknown }; transport: { type: "webrtc"; sdp: string } }, options: { signal: AbortSignal; runId?: string }) {
  const response = await fetch("https://api.openai.com/v1/live/sessions", {
    method: "POST", headers: openAiHeaders(), signal: options.signal,
    body: JSON.stringify({ session: { ...payload.session, model: directModel(payload.session.model) }, transport: payload.transport }),
  });
  if (!response.ok) throw new Error(`OpenAI voice startup failed (${response.status})`);
  const created = await response.json() as { session: { id: string }; transport: { type: "webrtc"; sdp: string } };
  if (!created.session?.id || !created.transport?.sdp) throw new Error("OpenAI returned an invalid voice session");
  let socket: Socket;
  try { socket = await attach(created.session.id, options.signal); }
  catch (error) {
    await fetch(`https://api.openai.com/v1/live/sessions/${encodeURIComponent(created.session.id)}/hangup`, { method: "POST", headers: openAiHeaders() }).catch(() => undefined);
    throw error;
  }
  const queue: Event[] = [{ type: "gateway.session.created", ...created } as Event];
  let wake: (() => void) | undefined;
  let ended = false;
  let closing: Promise<void> | undefined;
  const seen = new Set<string>();
  const push = (event: Event) => { queue.push(event); wake?.(); };
  const end = () => { ended = true; wake?.(); };
  let deadline = setTimeout(() => void close(), 12000);
  async function close() {
    if (closing) return closing;
    closing = (async () => {
      clearTimeout(deadline);
      if (!ended) {
        try { socket.send(JSON.stringify({ type: "session.close", event_id: crypto.randomUUID() })); } catch { /* socket lost */ }
        await fetch(`https://api.openai.com/v1/live/sessions/${encodeURIComponent(created.session.id)}/hangup`, { method: "POST", headers: openAiHeaders() }).catch(() => undefined);
      }
      socket.close(); end();
    })();
    return closing;
  }
  socket.onMessage((data) => {
    try {
      const event = JSON.parse(data) as Event & { event_id?: string };
      if (event.event_id && seen.has(event.event_id)) return;
      if (event.event_id) { seen.add(event.event_id); if (seen.size > 2048) seen.delete(seen.values().next().value!); }
      push(event);
      if (event.type === "session.closed") { clearTimeout(deadline); end(); socket.close(); }
    } catch { void close(); }
  });
  socket.onEnd(() => { if (!ended) { push({ type: "gateway.error", error: { message: "OpenAI voice connection ended" } } as Event); void close(); } });
  options.signal.addEventListener("abort", () => void close(), { once: true });
  if (options.signal.aborted) await close();
  return {
    async send(event: LiveCommand<Model>) {
      if (ended) throw new Error("OpenAI voice session ended");
      if (event.type === "gateway.heartbeat") {
        clearTimeout(deadline); deadline = setTimeout(() => void close(), 5000);
        push({ type: "gateway.heartbeat.ack" } as Event); return;
      }
      socket.send(JSON.stringify(event));
    },
    close,
    async *[Symbol.asyncIterator]() {
      while (!ended || queue.length) {
        const event = queue.shift();
        if (event) yield event;
        else await new Promise<void>((resolve) => { wake = resolve; });
      }
    },
  };
}
