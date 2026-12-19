// Server side of the direct phone connection (see openai-phone.ts). Both addresses are public, so each request
// proves itself: the incoming-call notice by the provider's signature, the tools address by the call's signed pass.
import { phoneModelFor, usesLivePhoneSpeech } from "./call-quality";
import {
  backendInstructions,
  conversationInstructions,
  phoneLiveConfigFor,
  phoneTransferTool,
  type LiveConfig,
} from "./live-relay.server";
import {
  isOpenAiPhoneReady,
  isValidOpenAiWebhook,
  mcpToolList,
  openAiAcceptBody,
  OPENAI_PHONE_VOICE_STYLE,
  phoneCallTokenSecret,
  tokenFromSipHeaders,
} from "./openai-phone";
import { PHONE_TOOLS_PATH } from "./phone-rules";
import { verifyPhoneBridgeToken } from "./phone-sip.server";
import { receptionistTools, runReceptionistToolForModel } from "./receptionist-data.server";

const OPENAI_API = "https://api.openai.com/v1/live/sessions";
type Waiter = { waitUntil?: (task: Promise<unknown>) => void };

function later(request: Request, task: Promise<unknown>) {
  const waitUntil = (request as Request & Waiter).waitUntil;
  if (waitUntil) waitUntil.call(request, task);
  else void task.catch(() => undefined);
}

async function callControl(sessionId: string, action: "accept" | "reject" | "hangup", body?: unknown) {
  const response = await fetch(`${OPENAI_API}/${encodeURIComponent(sessionId)}/${action}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env["OPENAI_API_KEY"]}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    console.error(`OpenAI phone ${action} failed [${response.status}]: ${detail}`);
  }
  return response.ok;
}

/** Asks GPT Live to open the call with the restaurant's greeting; the call continues even if this cannot be sent. */
async function requestGreeting(sessionId: string, content: string) {
  try {
    const response = (await fetch(`${OPENAI_API}/${encodeURIComponent(sessionId)}/attach`, {
      headers: { Upgrade: "websocket", Authorization: `Bearer ${process.env["OPENAI_API_KEY"]}` },
    })) as Response & { webSocket?: (WebSocket & { accept(): void }) | null };
    const socket = response.webSocket;
    if (!socket) throw new Error(`no socket [${response.status}]`);
    socket.accept();
    socket.send(JSON.stringify({ type: "session.instructions.append", event_id: crypto.randomUUID(), delegation_id: null, content: content.slice(0, 450) }));
    socket.send(JSON.stringify({ type: "session.commentary.append", event_id: crypto.randomUUID(), delegation_id: null, content: "Begin the conversation now, following the opening instructions provided." }));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    socket.close(1000, "Greeting sent");
  } catch (error) {
    console.error("OpenAI phone greeting could not be sent", error instanceof Error ? error.message : "");
  }
}

/** Handles the provider's notice that a call has arrived: accepts it for the restaurant named in the call's signed pass, refuses anything else. */
export async function handleOpenAiIncoming(request: Request): Promise<Response> {
  if (!isOpenAiPhoneReady(process.env)) return new Response("Not set up", { status: 503 });
  const body = await request.text();
  const valid = await isValidOpenAiWebhook(
    process.env["OPENAI_WEBHOOK_SECRET"]!.trim(),
    { id: request.headers.get("webhook-id"), timestamp: request.headers.get("webhook-timestamp"), signature: request.headers.get("webhook-signature") },
    body,
  );
  if (!valid) return new Response("Signature rejected", { status: 400 });
  let event: { type?: string; data?: { type?: string; session_id?: string; sip_headers?: unknown } };
  try { event = JSON.parse(body) as typeof event; } catch { return new Response("Invalid body", { status: 400 }); }
  const sessionId = event.data?.session_id;
  if (event.type !== "live.transport.incoming" || event.data?.type !== "sip" || !sessionId) return new Response("ignored");

  // A refused call returns to Twilio as busy, and the usual phone voice then answers the caller.
  const refuse = async (reason: string) => {
    console.error("OpenAI phone call refused:", reason);
    await callControl(sessionId, "reject", { status_code: 486 });
    return new Response("refused");
  };
  const token = tokenFromSipHeaders(event.data.sip_headers);
  const verified = await verifyPhoneBridgeToken(token, phoneCallTokenSecret(process.env));
  if (!token || !verified) return refuse("missing or invalid call pass");
  let config: LiveConfig;
  try { config = await phoneLiveConfigFor(verified); } catch { return refuse("call is not active"); }
  if (!usesLivePhoneSpeech(config.restaurant.call_quality, true)) return refuse("restaurant is not on the test choice");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Only the first notice for a call is acted on; repeats find the session already saved.
  const { data: claimed } = await supabaseAdmin.from("calls").update({ session_id: sessionId }).eq("id", config.callId).is("session_id", null).select("id").maybeSingle();
  if (!claimed) return new Response("duplicate");

  const accepted = await callControl(sessionId, "accept", openAiAcceptBody({
    liveInstructions: `${conversationInstructions(config)}\n${OPENAI_PHONE_VOICE_STYLE}`,
    backendInstructions: backendInstructions(config),
    voice: config.voice,
    backendModel: phoneModelFor(config.restaurant.call_quality),
    toolsUrl: `${new URL(request.url).origin}${PHONE_TOOLS_PATH}`,
    token,
  }));
  if (!accepted) {
    await supabaseAdmin.from("calls").update({ session_id: null }).eq("id", config.callId);
    await callControl(sessionId, "reject", { status_code: 486 });
    return new Response("not accepted");
  }
  later(request, requestGreeting(sessionId, config.openingInstructions));
  return new Response("accepted");
}

const rpc = (id: unknown, result: unknown) => Response.json({ jsonrpc: "2.0", id, result });
const rpcError = (id: unknown, code: number, message: string, status = 200) => Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status });

/** The tools address: runs the restaurant's existing actions for one live call, named by that call's signed pass. */
export async function handlePhoneTools(request: Request): Promise<Response> {
  if (!isOpenAiPhoneReady(process.env)) return new Response("Not set up", { status: 503 });
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const verified = await verifyPhoneBridgeToken(token, phoneCallTokenSecret(process.env));
  if (!verified) return new Response("Unauthorized", { status: 401 });
  let message: { id?: unknown; method?: string; params?: { name?: string; arguments?: unknown; protocolVersion?: string } };
  try { message = (await request.json()) as typeof message; } catch { return rpcError(null, -32700, "Parse error", 400); }
  if (!message || Array.isArray(message) || typeof message.method !== "string") return rpcError(null, -32600, "Invalid request", 400);
  const { id, method, params } = message;
  if (method.startsWith("notifications/")) return new Response(null, { status: 202 });
  if (method === "ping") return rpc(id, {});
  if (method === "initialize")
    return rpc(id, { protocolVersion: params?.protocolVersion ?? "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "3onshift-restaurant", version: "1.0.0" } });

  let config: LiveConfig;
  try { config = await phoneLiveConfigFor(verified); } catch { return new Response("Call is not active", { status: 403 }); }
  const canTransfer = Boolean(config.staffHandoverNumber);
  if (method === "tools/list") return rpc(id, { tools: mcpToolList(canTransfer ? [...receptionistTools, phoneTransferTool] : receptionistTools) });
  if (method !== "tools/call" || typeof params?.name !== "string") return rpcError(id, -32601, "Method not found");

  let result: { message?: string; error?: string };
  if (params.name === "transfer_to_staff" && canTransfer) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: call } = await supabaseAdmin.from("calls").update({ outcome: "transferred", ended_at: new Date().toISOString() }).eq("id", config.callId).eq("outcome", "in_progress").select("session_id").maybeSingle();
    // Ending the AI's part of the call a moment later lets it say so first; Twilio then rings the staff number.
    if (call?.session_id) {
      const sessionId = call.session_id;
      later(request, new Promise((resolve) => setTimeout(resolve, 5000)).then(() => callControl(sessionId, "hangup")));
    }
    result = { message: "Connecting caller to restaurant staff. Tell the caller you are putting them through now." };
  } else {
    result = await runReceptionistToolForModel({ restaurant: config.restaurant, openingHours: config.openingHours, callId: config.callId }, params.name, JSON.stringify(params.arguments ?? {}));
  }
  return rpc(id, { content: [{ type: "text", text: JSON.stringify(result) }], isError: Boolean(result.error) });
}
