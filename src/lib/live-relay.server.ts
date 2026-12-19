import {
  type LiveCommand,
  type LiveEvent,
} from "./ai-types";
import { connectDirectLive } from "./openai-direct.server";
import { phoneModelFor, type PhoneCallModel } from "./call-quality";
import { phoneHistoryFor, type PhoneHistory } from "./phone-history.server";
import { assistantGuidanceBlock } from "./agent-prompt";
import type { Database } from "@/integrations/supabase/types";
import {
  receptionistOrderRules,
  receptionistClockLine,
  callerNumberRule,
  loadReceptionistData,
  receptionistTools,
  runReceptionistToolForModel,
  RECEPTIONIST_ACCURACY_RULES,
} from "./receptionist-data.server";
import { isSafeHandoverNumber, normaliseAuNumber } from "./phone-rules";
import { verifyPhoneBridgeToken, type PhoneBridgeTokenPayload } from "./phone-sip.server";
import { resolveVoiceConfig, type LiveVoiceId } from "./voice-config";
import type { VoiceToolContext } from "./voice-tools";

type Restaurant = Database["public"]["Tables"]["restaurants"]["Row"];
type OpeningHours = Database["public"]["Tables"]["opening_hours"]["Row"][];

export type LiveConfig = {
  liveModel: "openai/gpt-live-1.1";
  backendModel: PhoneCallModel;
  openingInstructions: string;
  restaurant: Restaurant;
  openingHours: OpeningHours;
  callId: string;
  menuText: string;
  sharedInstructions?: string;
  voice: LiveVoiceId;
  instructionName: string;
  autoSwitchLanguage: boolean;
  isPhoneCall?: boolean;
  /** The number the customer is ringing from, as recorded for the call; phone calls only. */
  callerNumber?: string | null;
  staffHandoverNumber?: string | null;
};

export type LiveSocket = {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onMessage(handler: (data: unknown) => void): void;
  onClose(handler: () => void): void;
  onError(handler: () => void): void;
};

export type LiveExecutionContext = { waitUntil(task: Promise<unknown>): void };
type WorkerSocket = WebSocket & { accept(): void };
declare const WebSocketPair: { new (): { 0: WorkerSocket; 1: WorkerSocket } };
type Transcript = {
  role: "user" | "assistant";
  text: string;
  start_ms: number;
  end_ms: number;
  listeningSound: boolean;
};
type ProviderEvent = LiveEvent<LiveConfig["liveModel"]>;
type DelegationEvent = Extract<ProviderEvent, { type: "session.delegation.created" }>;
type VoiceSession = Awaited<ReturnType<typeof connectDirectLive>>;

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function getLiveConfig(request: Request): Promise<LiveConfig> {
  const token = new URL(request.url).searchParams.get("token");
  if (!token || token.length !== 64) throw new Error("A valid test-call access token is required");
  const tokenHash = await hashToken(token);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: access, error: accessError } = await supabaseAdmin
    .from("voice_access_tokens")
    .select("id, restaurant_id, call_id, expires_at, used_at")
    .eq("token_hash", tokenHash)
    .gt("expires_at", new Date().toISOString())
    .is("used_at", null)
    .maybeSingle();
  if (accessError || !access?.call_id)
    throw new Error("This test-call link is invalid, expired or already used");
  const { data: claimed, error: claimError } = await supabaseAdmin
    .from("voice_access_tokens")
    .update({ used_at: new Date().toISOString() })
    .eq("id", access.id)
    .is("used_at", null)
    .select("id")
    .single();
  if (claimError || !claimed) throw new Error("This test-call link has already been used");
  const { restaurant, openingHours, menuText, sharedInstructions } = await loadReceptionistData(access.restaurant_id);
  const voiceCfg = resolveVoiceConfig(restaurant.voice);
  return {
    liveModel: "openai/gpt-live-1.1",
    backendModel: phoneModelFor(restaurant.call_quality),
    restaurant,
    openingHours,
    callId: access.call_id,
    menuText,
    sharedInstructions: sharedInstructions ?? "",
    voice: voiceCfg.liveVoice,
    instructionName: voiceCfg.instructionName,
    autoSwitchLanguage: voiceCfg.autoSwitchLanguage,
    openingInstructions: `Start now in warm, natural ${voiceCfg.instructionName}. Use this approved greeting naturally: “${restaurant.greeting || `Thanks for calling ${restaurant.name}. How can I help you today?`}” Then listen.`,
  };
}

export function validateLiveUpgrade(
  request: Request,
  options: { allowMissingOrigin?: boolean } = {},
): Response | null {
  const origin = request.headers.get("origin");
  if (origin === null ? !options.allowMissingOrigin : origin !== new URL(request.url).origin)
    return new Response("Voice connection origin rejected", { status: 403 });
  if (request.method !== "GET" || request.headers.get("upgrade")?.toLowerCase() !== "websocket")
    return new Response("WebSocket required", { status: 426 });
  return null;
}

function workerSocket(socket: WorkerSocket): LiveSocket {
  return {
    get readyState() {
      return socket.readyState;
    },
    send: (data) => socket.send(data),
    close: (code, reason) => socket.close(code, reason),
    onMessage: (handler) => socket.addEventListener("message", (event) => handler(event.data)),
    onClose: (handler) => socket.addEventListener("close", handler),
    onError: (handler) => socket.addEventListener("error", handler),
  };
}

export async function validatePhoneLiveUpgrade(request: Request): Promise<Response | null> {
  if (request.method !== "GET" || request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return new Response("WebSocket required", { status: 426 });
  }
  const token = new URL(request.url).searchParams.get("token");
  const verified = await verifyPhoneBridgeToken(token);
  if (!verified) {
    return new Response("Invalid or expired phone bridge token", { status: 403 });
  }
  return null;
}

export async function getPhoneLiveConfig(request: Request): Promise<LiveConfig> {
  const token = new URL(request.url).searchParams.get("token");
  const verified = await verifyPhoneBridgeToken(token);
  if (!verified) throw new Error("Invalid or expired phone bridge token");
  return phoneLiveConfigFor(verified);
}

/** Loads one live phone call's restaurant, menu and rules from an already verified call token. */
export async function phoneLiveConfigFor(verified: PhoneBridgeTokenPayload): Promise<LiveConfig> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: call, error: callError } = await supabaseAdmin
    .from("calls")
    .select("id, restaurant_id, provider_call_id, outcome, customer_phone")
    .eq("id", verified.callId)
    .eq("restaurant_id", verified.restaurantId)
    .eq("provider_call_id", verified.callSid)
    .maybeSingle();
  if (callError || !call || call.outcome !== "in_progress") {
    throw new Error("Phone call session not found or no longer active");
  }
  const [{ restaurant, openingHours, menuText, sharedInstructions }, { data: setup }] = await Promise.all([
    loadReceptionistData(verified.restaurantId),
    supabaseAdmin
      .from("phone_setups")
      .select("existing_number")
      .eq("restaurant_id", verified.restaurantId)
      .maybeSingle(),
  ]);
  const staffHandoverNumber = isSafeHandoverNumber(
    restaurant.transfer_phone,
    restaurant.phone_number,
    setup?.existing_number || null,
  )
    ? normaliseAuNumber(restaurant.transfer_phone)
    : null;
  const voiceCfg = resolveVoiceConfig(restaurant.voice);
  return {
    liveModel: "openai/gpt-live-1.1",
    backendModel: phoneModelFor(restaurant.call_quality),
    restaurant,
    openingHours,
    callId: call.id,
    menuText,
    sharedInstructions: sharedInstructions ?? "",
    voice: voiceCfg.liveVoice,
    instructionName: voiceCfg.instructionName,
    autoSwitchLanguage: voiceCfg.autoSwitchLanguage,
    isPhoneCall: true,
    callerNumber: call.customer_phone,
    staffHandoverNumber,
    openingInstructions: `Start now in warm, natural ${voiceCfg.instructionName}. Use this approved greeting naturally: “${restaurant.greeting || `Thanks for calling ${restaurant.name}. How can I help you today?`}” Then listen.`,
  };
}

export async function handlePhoneLiveRequest(request: Request): Promise<Response> {
  const waitUntil = (request as Request & Partial<LiveExecutionContext>).waitUntil;
  if (!waitUntil) return new Response("Live runtime unavailable", { status: 503 });
  const rejected = await validatePhoneLiveUpgrade(request);
  if (rejected) return rejected;
  try {
    const config = await getPhoneLiveConfig(request);
    const pair = new WebSocketPair();
    pair[1].accept();
    bindLiveConnection(workerSocket(pair[1]), config, { waitUntil });
    const response: ResponseInit & { webSocket: WebSocket } = { status: 101, webSocket: pair[0] };
    return new Response(null, response);
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "Phone voice setup failed", {
      status: 403,
    });
  }
}

export async function handleLiveRequest(request: Request): Promise<Response> {
  const waitUntil = (request as Request & Partial<LiveExecutionContext>).waitUntil;
  if (!waitUntil) return new Response("Live runtime unavailable", { status: 503 });
  const rejected = validateLiveUpgrade(request);
  if (rejected) return rejected;
  try {
    const config = await getLiveConfig(request);
    const pair = new WebSocketPair();
    pair[1].accept();
    bindLiveConnection(workerSocket(pair[1]), config, { waitUntil });
    const response: ResponseInit & { webSocket: WebSocket } = { status: 101, webSocket: pair[0] };
    return new Response(null, response);
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "Voice setup failed", {
      status: 403,
    });
  }
}

export function conversationInstructions(config: LiveConfig) {
  const languageRule = config.autoSwitchLanguage
    ? `Speak natural ${config.instructionName} by default; if the caller speaks or requests another language, reply naturally in their language.`
    : `Speak natural ${config.instructionName}.`;
  return `You are ${config.restaurant.receptionist_name}, the calm, warm phone receptionist for ${config.restaurant.name} in Australia.
${languageRule} Keep replies brief and clear, in everyday words like a friendly person on the restaurant's phone. Answer what the caller just asked before asking for anything else, and never ask again for a detail already given. You help with pickup orders, delivery orders, table reservations and restaurant questions.
Backchannel policy: Use moderate listening sounds without taking over.
Interruption policy: Stop your main answer and listen when the caller interrupts; retain the backend task for safe continuation.
Delegation policy:
Backend tools: Read the current menu and rules, prepare and confirm orders, prepare and confirm reservations, cancel pending actions and request staff callbacks.
Delegate to the backend when: The caller asks about menu details, prices, availability, opening hours, delivery, wants to order or book, or corrects an earlier request.
Do not delegate to the backend when: Greeting, asking a clarifying question, or repeating a still-current answer.
Never invent prices, ingredients, allergen assurances or availability. For uncertain allergies, complaints or unusual requests, offer staff assistance.
Customer details: before an order, booking or callback is prepared, ask the customer for their name yourself and hear it; never continue with a missing or made-up name or number.${config.isPhoneCall ? `\n${callerNumberRule(config.callerNumber ?? null)}` : ""}
Never announce an order or reservation as saved until the backend confirms the result. An order or booking must be prepared, fully read back, explicitly confirmed by the caller, then confirmed with the matching operation ID.
${assistantGuidanceBlock(config.sharedInstructions, config.restaurant.agent_prompt)}`;
}

/** Joins word-by-word captions into one message per speaker turn, so the backend re-reads far fewer tokens on every step. */
export function mergeTurns(parts: Array<{ role: "user" | "assistant"; text: string }>) {
  const turns: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const { role, text } of parts) {
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.content += text;
    else turns.push({ role, content: text });
  }
  return turns
    .map((turn) => ({ role: turn.role, content: turn.content.trim() }))
    .filter((turn) => turn.content);
}

/** A tool request left without a result makes every later reply fail, so each one gets a result before the call continues. */
export function missingToolOutputs(
  messages: ReadonlyArray<{ type?: string | undefined; call_id?: string | null | undefined }>,
) {
  const answered = new Set(
    messages.filter((item) => item.type === "function_call_output").map((item) => item.call_id),
  );
  return messages
    .filter((item) => item.type === "function_call" && item.call_id && !answered.has(item.call_id))
    .map((item) => ({
      type: "function_call_output" as const,
      call_id: item.call_id as string,
      output: JSON.stringify({ error: "This action did not finish. Nothing was saved by it." }),
    }));
}

function isListeningSound(text: string) {
  const normalized = text.toLowerCase().replace(/[\s\p{Pd}]/gu, "");
  return /^(?:m+hm+|uhhuh)[.,!]*$/.test(normalized);
}

export const phoneTransferTool = {
  type: "function" as const,
  name: "transfer_to_staff",
  description:
    "Hand the live phone call directly to restaurant staff when the caller asks for a person, or for uncertain allergies, complaints or requests you cannot safely handle.",
  parameters: {
    type: "object",
    properties: { reason: { type: "string" } },
    required: ["reason"],
    additionalProperties: false,
  },
  strict: true,
};

/** The answering model's instructions, shared by every way a spoken call reaches it. */
export function backendInstructions(config: LiveConfig): string {
  return `You are the verified backend for a spoken Australian restaurant receptionist at ${config.restaurant.name}.
Restaurant facts: phone ${config.restaurant.phone}; address ${config.restaurant.address_line1}, ${config.restaurant.suburb} ${config.restaurant.state} ${config.restaurant.postcode}; timezone ${config.restaurant.timezone}; cuisine ${config.restaurant.cuisine_type}; description ${config.restaurant.description}.
Approved restaurant questions and answers: ${JSON.stringify(config.restaurant.common_questions)}
Services: pickup ${config.restaurant.pickup_enabled}; delivery ${config.restaurant.delivery_enabled}; reservations ${config.restaurant.reservations_enabled}; paused ${config.restaurant.ai_paused}.
Rules: pickup prep ${config.restaurant.pickup_preparation_minutes} minutes; delivery fee ${config.restaurant.delivery_fee_cents} cents; delivery minimum ${config.restaurant.delivery_minimum_cents} cents; reservation max party ${config.restaurant.reservation_max_party_size}; bookings up to ${config.restaurant.reservation_advance_days} days ahead (${config.restaurant.reservation_slot_minutes}-minute slots); approved allergen wording: ${config.restaurant.allergen_policy}.
Current menu and exact tool IDs:\n${config.menuText}
${receptionistOrderRules(config.restaurant)}
${RECEPTIONIST_ACCURACY_RULES}${config.isPhoneCall ? `\n${callerNumberRule(config.callerNumber ?? null)}` : ""}
${assistantGuidanceBlock(config.sharedInstructions, config.restaurant.agent_prompt)}
Transcripts may be incomplete or corrected. Use the latest correction. Cancel a replaced pending action before preparing its replacement.
To order, call prepare_order with exact item and option IDs. Read back every item, choice, customer detail, time and AUD total from its result. Only after explicit caller confirmation of that exact proposal call confirm_order with its operation_id and caller_confirmed true. If not confirmed, call it with false or cancel_prepared_action. Never reuse an operation for changed details.
Booking rules: minimum party ${config.restaurant.reservation_min_party_size}; notice ${config.restaurant.reservation_notice_minutes} minutes; approval required ${config.restaurant.reservation_requires_approval}. Guest email required ${config.restaurant.reservation_guest_email_required}. Custom question: ${config.restaurant.reservation_custom_question || "none"}; answer required ${config.restaurant.reservation_question_required}. Collect required guest email and custom answer before preparing a booking. Never invent an email or answer. Use null seating_area_id for no preference. If a saved reservation is pending, say it awaits restaurant approval, not that it is confirmed.
To book, call prepare_reservation, read back the exact proposal, then call confirm_reservation only after explicit confirmation.
Use ${config.isPhoneCall && config.staffHandoverNumber ? "transfer_to_staff (to transfer the caller live to a person) or request_callback" : "request_callback"} for uncertain allergies, complaints or requests the tools cannot safely handle. Return concise verified facts in at most 140 words, as plain sentences without markdown. For allergy questions give only the listed allergens and the approved wording; never say an allergen is absent or not listed. Do not claim success until a tool confirms it. When a tool returns an error, state that reason plainly and what the caller can change (for example pickup instead of delivery, or another time); never describe it as a system fault and do not repeat the same call unchanged.
${receptionistClockLine(config.restaurant.timezone)}`;
}

// Built once per call: rebuilding them for every question changed the text and charged the whole conversation at full price again.
const callInstructions = new WeakMap<PhoneHistory, string>();

export async function answerQuestion(
  history: PhoneHistory,
  config: LiveConfig,
  correlation: { runID: string; sessionID: string; delegationID: string },
  signal: AbortSignal,
  consumeInput: () => void,
  onOperation: (message: string) => void,
  onTransfer?: (reason: string) => void,
) {
  const context: VoiceToolContext = {
    restaurant: config.restaurant,
    openingHours: config.openingHours,
    callId: config.callId,
  };
  const instructions = callInstructions.get(history) ?? backendInstructions(config);
  callInstructions.set(history, instructions);
  const tools =
    config.isPhoneCall && config.staffHandoverNumber
      ? [...receptionistTools, phoneTransferTool]
      : receptionistTools;

  for (let step = 0; step < 50; step++) {
    signal.throwIfAborted();
    consumeInput();
    let answer = "";
    const calls = await history.step({
      instructions, tools, signal,
      onDelta: () => undefined,
      onAnswer: (text) => { answer = text; },
      strictOutput: true,
      runId: correlation.runID,
      metadata: { live_session_id: correlation.sessionID, delegation_id: correlation.delegationID },
    });
    if (!calls.length) {
      if (!answer.trim()) throw new Error("The backend response had no answer");
      return answer;
    }
    for (const call of calls) {
      let result: { ok?: boolean; data?: unknown; error?: string; message?: string };
      if (call.name === "transfer_to_staff" && config.isPhoneCall && config.staffHandoverNumber) {
        let reason = "Caller asked for restaurant staff";
        try {
          const parsed = JSON.parse(call.arguments) as { reason?: string };
          if (parsed.reason?.trim()) reason = parsed.reason.trim();
        } catch {
          // keep default reason
        }
        onTransfer?.(reason);
        result = { ok: true, message: "Connecting caller to restaurant staff." };
      } else {
        result = await runReceptionistToolForModel(context, call.name, call.arguments);
      }
      if (result.message) onOperation(result.message);
      history.addToolOutput(call.call_id, JSON.stringify(result));
    }
  }
  throw new Error("The backend task exceeded its step limit");
}

function* commentaryChunks(content: string) {
  const encoder = new TextEncoder();
  let chunk = "";
  let bytes = 0;
  for (const [word] of content.matchAll(/\S+\s*|\s+/gu)) {
    if (chunk && bytes + encoder.encode(word).length > 480) {
      yield chunk;
      chunk = "";
      bytes = 0;
    }
    for (const character of word) {
      const size = encoder.encode(character).length;
      if (bytes + size > 480) {
        yield chunk;
        chunk = "";
        bytes = 0;
      }
      chunk += character;
      bytes += size;
    }
  }
  if (chunk) yield chunk;
}

export function bindLiveConnection(
  browser: LiveSocket,
  configuration: LiveConfig,
  execution: LiveExecutionContext,
): void {
  const config = { ...configuration };
  const runID = crypto.randomUUID();
  const setupAbort = new AbortController();
  let gateway: VoiceSession | undefined;
  let sessionID: string | undefined;
  let starting = false;
  let closing = false;
  let finished = false;
  let revision = 0;
  let task: AbortController | undefined;
  let usageSeconds = 0;
  let transferRequested = false;
  const pendingDelegations: Array<{ event: DelegationEvent; operationMessage?: string }> = [];
  let completedDelegation: (typeof pendingDelegations)[number] | undefined;
  const backendHistory = phoneHistoryFor(config.backendModel, { channel: config.isPhoneCall ? "phone" : "web_call", restaurantId: config.restaurant.id });
  let transcriptCursor = 0;
  let restartTimer: ReturnType<typeof setTimeout> | undefined;
  let browserReady = false;
  let greetingRequested = false;
  let greetingCommand: { id: string; type: "instructions" | "commentary" } | undefined;
  let greetingTimer: ReturnType<typeof setTimeout> | undefined;
  const startTimer = setTimeout(() => {
    emit({ type: "app.error", error: { message: "Voice startup message timed out" } });
    stop();
  }, 5000);
  const transcripts: Transcript[] = [];
  const delegations = new Set<string>();

  function emit(event: object) {
    if (browser.readyState !== 1) return;
    try {
      browser.send(JSON.stringify(event));
    } catch {
      stop();
    }
  }
  function close(socket?: LiveSocket) {
    if (!socket || socket.readyState === 3) return;
    try {
      socket.close(1000, "Call ended");
    } catch {
      return;
    }
  }
  function clearGreeting() {
    clearTimeout(greetingTimer);
    greetingCommand = undefined;
  }
  function requestGreeting() {
    const content = config.openingInstructions.trim();
    if (!content || !browserReady || !sessionID || greetingRequested || closing) return;
    greetingRequested = true;
    if (new TextEncoder().encode(content).length > 480) {
      emit({
        type: "app.greeting.error",
        error: { message: "The opening instructions are too long" },
      });
      return;
    }
    greetingCommand = { id: crypto.randomUUID(), type: "instructions" };
    greetingTimer = setTimeout(() => {
      clearGreeting();
      emit({
        type: "app.greeting.error",
        error: { message: "The opening could not be confirmed" },
      });
    }, 10_000);
    sendGateway({
      type: "session.instructions.append",
      event_id: greetingCommand.id,
      delegation_id: null,
      content,
    });
  }
  function discardPendingWork() {
    pendingDelegations.length = 0;
    completedDelegation = undefined;
    clearTimeout(restartTimer);
    task?.abort();
  }
  async function recordCall() {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("calls")
      .update({
        ended_at: new Date().toISOString(),
        outcome: transferRequested
          ? "transferred"
          : transcripts.some((item) => item.role === "user")
            ? "completed"
            : "failed",
        transcript: transcripts
          .map((item) => `${item.role === "user" ? "Caller" : "Receptionist"}: ${item.text}`)
          .join("\n"),
        summary: transcripts
          .filter((item) => item.role === "user")
          .map((item) => item.text)
          .join(" ")
          .slice(0, 1200),
        session_id: sessionID ?? null,
        run_id: runID,
        usage_seconds: usageSeconds,
      })
      .eq("id", config.callId);
  }
  function finish() {
    if (finished) return;
    finished = closing = true;
    clearTimeout(startTimer);
    clearTimeout(restartTimer);
    clearGreeting();
    discardPendingWork();
    setupAbort.abort();
    if (gateway) execution.waitUntil(gateway.close());
    execution.waitUntil(recordCall());
    close(browser);
  }
  function stop() {
    if (closing) return;
    closing = true;
    discardPendingWork();
    clearTimeout(startTimer);
    clearGreeting();
    if (gateway) execution.waitUntil(gateway.close());
    else finish();
  }
  function sendGateway(event: LiveCommand<LiveConfig["liveModel"]>) {
    if (!gateway || closing) return;
    execution.waitUntil(
      gateway.send(event).catch(() => {
        emit({ type: "app.error", error: { message: "Voice command could not be sent" } });
        stop();
      }),
    );
  }
  function scheduleDelegation() {
    clearTimeout(restartTimer);
    if (closing || task || pendingDelegations.length === 0) return;
    restartTimer = setTimeout(() => void runDelegation(), 300);
  }
  function deliverResult(delegationID: string, answer: string, operationMessage?: string) {
    if (closing) return;
    if (!gateway) return stop();
    try {
      for (const content of commentaryChunks(answer))
        sendGateway({
          type: "session.commentary.append",
          event_id: crypto.randomUUID(),
          delegation_id: delegationID,
          content,
        });
      if (operationMessage)
        emit({
          type: "app.operation.update",
          delegation_id: delegationID,
          message: operationMessage,
        });
      completedDelegation = pendingDelegations.shift();
    } catch {
      stop();
    }
  }
  async function runDelegation() {
    const pending = pendingDelegations[0];
    const event = pending?.event;
    const id = event?.delegation?.id;
    if (!pending || !event || !id || !sessionID || closing || task) return;
    if (!transcripts.some(({ role, text }) => role === "user" && text.trim())) return;
    const controller = new AbortController();
    task = controller;
    let taskRevision = revision;
    try {
      const answer = await answerQuestion(
        backendHistory,
        config,
        { runID, sessionID, delegationID: id },
        controller.signal,
        () => {
          const updates = transcripts.slice(transcriptCursor);
          if (updates.some(({ role, listeningSound }) => role === "user" && !listeningSound))
            delete pending.operationMessage;
          // Appended only, never rewritten, so earlier messages stay identical and are billed at the cached rate.
          for (const message of mergeTurns(updates)) {
            if (message.role === "user") backendHistory.addUser(message.content);
            else backendHistory.addAssistant(message.content);
          }
          transcriptCursor = transcripts.length;
          taskRevision = revision;
        },
        (message) => {
          pending.operationMessage = message;
        },
        (reason) => {
          transferRequested = true;
          emit({ type: "app.transfer", reason });
        },
      );
      if (closing || controller.signal.aborted || taskRevision !== revision) return;
      deliverResult(id, answer.trim(), pending.operationMessage);
    } catch {
      if (closing || controller.signal.aborted) return;
      backendHistory.completePendingTools();
      backendHistory.addAssistant("The backend attempt failed. Completed tool results remain valid; verify uncertain actions before any retry.");
      if (taskRevision !== revision) return;
      deliverResult(
        id,
        "The restaurant system could not finish that request. Ask whether the caller wants staff assistance or wants to try again.",
      );
    } finally {
      if (task === controller) task = undefined;
      scheduleDelegation();
    }
  }
  function queueDelegation(event: DelegationEvent) {
    pendingDelegations.push({ event });
    emit({ type: "app.delegation.pending", delegation_id: event.delegation?.id });
    scheduleDelegation();
  }
  function receiveGateway(event: ProviderEvent) {
    try {
      if (browser.readyState === 1) browser.send(JSON.stringify(event));
      if (event.type === "session.closed") {
        if (typeof event.usage?.seconds === "number")
          usageSeconds = Math.max(15, event.usage.seconds);
        return finish();
      }
      if (event.type === "gateway.session.closing" || event.type === "gateway.error") return stop();
      if (closing) return;
      if (event.type === "gateway.session.created") {
        sessionID = event.session?.id;
        requestGreeting();
      }
      if (event.type === "session.usage.updated" && typeof event.usage?.seconds === "number")
        usageSeconds = Math.max(15, event.usage.seconds);
      if (
        greetingCommand &&
        event.type === `session.${greetingCommand.type}.appended` &&
        "client_event_id" in event &&
        event.client_event_id === greetingCommand.id
      ) {
        if (greetingCommand.type === "instructions") {
          greetingCommand = { id: crypto.randomUUID(), type: "commentary" };
          sendGateway({
            type: "session.commentary.append",
            event_id: greetingCommand.id,
            delegation_id: null,
            content: "Begin the conversation now, following the opening instructions provided.",
          });
        } else {
          clearGreeting();
          emit({ type: "app.greeting.accepted" });
        }
      } else if (
        greetingCommand &&
        event.type === "error" &&
        event.error?.client_event_id === greetingCommand.id
      ) {
        clearGreeting();
        emit({
          type: "app.greeting.error",
          error: { message: event.error.message ?? "The opening was rejected" },
        });
      }
      if (
        event.type === "session.input_transcript.delta" ||
        event.type === "session.output_transcript.delta"
      ) {
        const role = event.type === "session.input_transcript.delta" ? "user" : "assistant";
        if (!event.delta?.trim()) return;
        const listeningSound = role === "user" && Boolean(task) && isListeningSound(event.delta);
        transcripts.push({
          role,
          text: event.delta,
          start_ms: event.start_ms ?? 0,
          end_ms: event.end_ms ?? 0,
          listeningSound,
        });
        if (listeningSound) return;
        if (role === "user") {
          revision++;
          const offset = completedDelegation?.event.offset_ms;
          if (
            pendingDelegations.length === 0 &&
            completedDelegation &&
            typeof offset === "number" &&
            Number.isFinite(offset) &&
            offset >= 0 &&
            typeof event.start_ms === "number" &&
            event.start_ms >= 0 &&
            event.start_ms <= offset
          ) {
            pendingDelegations.push(completedDelegation);
            completedDelegation = undefined;
          }
          if (pendingDelegations.length)
            emit({
              type: "app.delegation.pending",
              delegation_id: pendingDelegations[0]?.event.delegation?.id,
            });
        }
        scheduleDelegation();
      } else if (event.type === "session.delegation.created") {
        const id = event.delegation?.id;
        if (id && event.delegation?.target === "client" && !delegations.has(id)) {
          delegations.add(id);
          queueDelegation(event);
        }
      }
    } catch {
      emit({ type: "app.error", error: { message: "Invalid voice event or lost connection" } });
      stop();
    }
  }
  async function startSession(sdp: string) {
    if (closing || browser.readyState !== 1) return;
    clearTimeout(startTimer);
    const accepted = await connectDirectLive(
      {
        session: {
          model: config.liveModel,
          instructions: conversationInstructions(config),
          audio: { output: { voice: config.voice } },
          delegation: { type: "client" },
        },
        transport: { type: "webrtc", sdp },
      },
      { signal: setupAbort.signal, runId: runID },
    );
    if (closing || browser.readyState !== 1) {
      execution.waitUntil(accepted.close());
      return;
    }
    gateway = accepted;
    execution.waitUntil(
      (async () => {
        try {
          for await (const event of accepted) receiveGateway(event);
        } catch {
          if (!closing)
            emit({ type: "app.error", error: { message: "Voice gateway connection failed" } });
        } finally {
          finish();
        }
      })(),
    );
  }
  browser.onMessage((data) => {
    try {
      if (typeof data !== "string" || data.length > 64 * 1024)
        throw new Error("Invalid client message");
      const event = JSON.parse(data);
      if (event.type === "session.close") return stop();
      if (closing) return;
      if (!gateway) {
        if (
          starting ||
          event.type !== "app.start" ||
          typeof event.sdp !== "string" ||
          !event.sdp.trim()
        )
          throw new Error("Voice startup message required");
        starting = true;
        execution.waitUntil(
          startSession(event.sdp).catch((error) => {
            if (!closing)
              emit({
                type: "app.error",
                error: { message: error instanceof Error ? error.message : "Voice startup failed" },
              });
            stop();
          }),
        );
        return;
      }
      if (event.type === "app.ready") {
        browserReady = true;
        requestGreeting();
        return;
      }
      if (event.type !== "gateway.heartbeat") throw new Error("Unsupported client event");
      sendGateway({ type: "gateway.heartbeat" });
    } catch {
      emit({
        type: "app.error",
        error: { message: "Voice connection could not be started or continued" },
      });
      stop();
    }
  });
  browser.onClose(stop);
  browser.onError(stop);
}
