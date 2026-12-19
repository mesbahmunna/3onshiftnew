import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectDirectLive, directResponse, openAiHeaders } from "./openai-direct.server";
const { socket } = vi.hoisted(() => ({ socket: { send: vi.fn(), close: vi.fn(), terminate: vi.fn(), handlers: {} as Record<string, (...args: unknown[]) => void> } }));
vi.mock("ws", () => ({ WebSocket: class {
  constructor() { queueMicrotask(() => socket.handlers["open"]?.()); }
  once(name: string, fn: (...args: unknown[]) => void) { socket.handlers[name] = fn; }
  on(name: string, fn: (...args: unknown[]) => void) { socket.handlers[name] = fn; }
  send = socket.send; close = socket.close; terminate = socket.terminate;
} }));
describe("direct OpenAI calls", () => {
  beforeEach(() => { vi.stubEnv("OPENAI_API_KEY", "synthetic-test-key"); socket.handlers = {}; vi.clearAllMocks(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it("refuses a missing key without fallback", () => {
    vi.stubEnv("OPENAI_API_KEY", ""); expect(() => openAiHeaders()).toThrow("not configured");
  });
  it("streams mini answers directly with the server key and no stored response", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('data: {"type":"response.output_text.delta","delta":"Hello"}\n\ndata: {"type":"response.completed","response":{"status":"completed","output":[]}}\n\n'));
    vi.stubGlobal("fetch", fetcher);
    const events = [];
    for await (const event of directResponse({ model: "openai/gpt-5.4-mini", input: "Hi" }, {})) events.push(event);
    expect(events).toHaveLength(2);
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect(options.headers.Authorization).toBe("Bearer synthetic-test-key");
    expect(JSON.parse(options.body)).toMatchObject({ model: "gpt-5.4-mini", stream: true, store: false });
  });
  for (const status of [401, 402, 403, 429]) it(`does not fall back or retry after ${status}`, async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("refused", { status })); vi.stubGlobal("fetch", fetcher);
    await expect(async () => { for await (const _ of directResponse({ model: "openai/gpt-5.4-mini", input: "Hi" }, {})) { /* drain */ } }).rejects.toThrow(String(status));
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("creates direct speech, attaches tools, acknowledges heartbeats locally and closes the paid session", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ session: { id: "live_test" }, transport: { type: "webrtc", sdp: "answer" } })).mockResolvedValue(new Response()); vi.stubGlobal("fetch", fetcher);
    const live = await connectDirectLive({ session: { model: "openai/gpt-live-1.1", delegation: { type: "client" } }, transport: { type: "webrtc", sdp: "offer" } }, { signal: new AbortController().signal });
    const iterator = live[Symbol.asyncIterator]();
    expect((await iterator.next()).value).toMatchObject({ type: "gateway.session.created", transport: { sdp: "answer" } });
    await live.send({ type: "gateway.heartbeat" });
    expect((await iterator.next()).value).toMatchObject({ type: "gateway.heartbeat.ack" });
    expect(socket.send).not.toHaveBeenCalled();
    await live.send({ type: "session.commentary.append", event_id: "test", delegation_id: null, content: "Hello" });
    expect(socket.send).toHaveBeenCalledWith(expect.stringContaining("session.commentary.append"));
    await live.close();
    expect(fetcher).toHaveBeenLastCalledWith("https://api.openai.com/v1/live/sessions/live_test/hangup", expect.any(Object));
    expect(JSON.parse(fetcher.mock.calls[0]![1].body).session.model).toBe("gpt-live-1.1");
    expect(socket.close).toHaveBeenCalledOnce();
  });
});
