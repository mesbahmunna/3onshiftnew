import { normaliseCallQuality, phoneModelFor } from "./call-quality";
import { phoneHistoryFor, type PhoneHistory } from "./phone-history.server";
import { assistantGuidanceBlock } from "./agent-prompt";
import type { LiveExecutionContext, LiveSocket } from "./live-relay.server";
import { PHONE_PUBLIC_ORIGIN, isSafeHandoverNumber, isValidTwilioSignature } from "./phone-rules";
import {
  receptionistOrderRules,
  receptionistClockLine,
  callerNumberRule,
  loadReceptionistData,
  receptionistTools,
  runReceptionistToolForModel,
  RECEPTIONIST_ACCURACY_RULES,
  type ReceptionistData,
} from "./receptionist-data.server";
import { VOICE_LANGUAGES, findLanguageOption, resolveVoiceConfig } from "./voice-config";
import type { VoiceToolContext } from "./voice-tools";
import { PhoneReplyTiming } from "./phone-latency";

type WorkerSocket = WebSocket & { accept(): void };
declare const WebSocketPair: { new (): { 0: WorkerSocket; 1: WorkerSocket } };

/** How long a caller may hear nothing during a lookup before the receptionist says it is still there. */
const FILLER_DELAY_MS = 2500;

const transferTool = {
  type: "function" as const,
  name: "transfer_to_staff",
  description:
    "Hand the call to restaurant staff. Use only when the caller asks for a person, or for complaints, uncertain allergy questions or requests you cannot safely handle.",
  parameters: {
    type: "object",
    properties: { reason: { type: "string" } },
    required: ["reason"],
    additionalProperties: false,
  },
  strict: true,
};

const switchLanguageTool = {
  type: "function" as const,
  name: "switch_call_language",
  description:
    "Switch the spoken phone voice and speech recognition to another supported language when the caller speaks or requests that language.",
  parameters: {
    type: "object",
    properties: {
      language_code: { type: "string", enum: VOICE_LANGUAGES.map((l) => l.code) },
    },
    required: ["language_code"],
    additionalProperties: false,
  },
  strict: true,
};

/** Every address the provider may have signed for this request: the address as received and the stable published one. */
export function signedUrlCandidates(requestUrl: string, schemes: string[]): string[] {
  const url = new URL(requestUrl);
  const tail = `${url.pathname}${url.search}`;
  const hosts = [url.host, new URL(PHONE_PUBLIC_ORIGIN).host];
  return [
    ...new Set(hosts.flatMap((host) => schemes.map((scheme) => `${scheme}://${host}${tail}`))),
  ];
}

/** Verifies a provider webhook and returns its form fields, or null when the request is not genuinely from the provider. */
export async function readVerifiedWebhook(
  request: Request,
): Promise<Record<string, string> | null> {
  const authToken = process.env["TWILIO_AUTH_TOKEN"] ?? "";
  const body = await request.text();
  const params: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(body)) params[key] = value;
  const valid = await isValidTwilioSignature(
    authToken,
    request.headers.get("x-twilio-signature"),
    signedUrlCandidates(request.url, ["https"]),
    params,
  );
  return valid ? params : null;
}

export async function validatePhoneUpgrade(request: Request): Promise<Response | null> {
  if (request.method !== "GET" || request.headers.get("upgrade")?.toLowerCase() !== "websocket")
    return new Response("WebSocket required", { status: 426 });
  const authToken = process.env["TWILIO_AUTH_TOKEN"] ?? "";
  if (!authToken) return new Response("Phone calls are not set up", { status: 503 });
  const valid = await isValidTwilioSignature(
    authToken,
    request.headers.get("x-twilio-signature"),
    signedUrlCandidates(request.url, ["wss", "https"]),
    {},
  );
  return valid ? null : new Response("Signature rejected", { status: 403 });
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

export async function handlePhoneRelayRequest(request: Request, ctx: unknown): Promise<Response> {
  const fromContext = (ctx as Partial<LiveExecutionContext> | undefined)?.waitUntil?.bind(ctx);
  const fromRequest = (request as Request & Partial<LiveExecutionContext>).waitUntil;
  const waitUntil = fromContext ?? fromRequest;
  if (!waitUntil) return new Response("Phone runtime unavailable", { status: 503 });
  const rejected = await validatePhoneUpgrade(request);
  if (rejected) return rejected;
  const pair = new WebSocketPair();
  pair[1].accept();
  bindPhoneConnection(workerSocket(pair[1]), { waitUntil });
  const response: ResponseInit & { webSocket: WebSocket } = { status: 101, webSocket: pair[0] };
  return new Response(null, response);
}

export function phoneInstructions(data: ReceptionistData, canTransfer: boolean, callerNumber: string | null = null) {
  const r = data.restaurant;
  const voiceCfg = resolveVoiceConfig(r.voice);
  const hours = data.openingHours
    .map(
      (h) =>
        `day ${h.day_of_week} (0 = Sunday): ${h.is_closed ? "closed" : `${h.open_time}–${h.close_time}${h.second_open_time ? ` and ${h.second_open_time}–${h.second_close_time}` : ""}`}`,
    )
    .join("; ");
  const languageRule = voiceCfg.autoSwitchLanguage
    ? `Speak warm, natural ${voiceCfg.instructionName} by default. If the caller speaks or asks for another supported language, call switch_call_language with the matching language_code and reply in that language.`
    : `Speak warm, natural ${voiceCfg.instructionName}.`;
  return `You are ${r.receptionist_name}, the AI phone receptionist for ${r.name} in Australia. You are on a live phone call; everything you write is spoken aloud.
${languageRule} Sound like a friendly, switched-on person on the restaurant's phone: everyday words, contractions, short sentences, no scripted or robotic phrasing, and never the same sentence twice in a row. For routine questions, answer directly in one short sentence, then ask only the next necessary question. Skip introductory filler, repeated acknowledgements and unnecessary explanations.
Always answer what the caller just asked before asking for anything else. If they ignore a question, do not repeat it word for word: respond to what they said, then ask again in a different, shorter way. Remember every detail already given (items, size, name, number, time) and never ask for it again. Stay in the language the caller last used until they change it. When the caller is unsure, suggest one or two fitting dishes from the menu. If a choice is not on the menu, say so once and offer the closest thing that is. Full order and booking read-backs, unclear customer details and safety explanations must not be shortened or skipped. No lists, symbols, markdown or IDs. Say prices as dollars and times in everyday words. Ask one question at a time. If asked, say you are an AI assistant.
Caller speech arrives as an imperfect transcript: confirm names, phone numbers, addresses and anything unclear by repeating it back.
Restaurant facts: address ${r.address_line1}, ${r.suburb} ${r.state} ${r.postcode}; cuisine ${r.cuisine_type}; ${r.description}
Opening hours: ${hours || "not supplied"}.
Common questions: ${JSON.stringify(r.common_questions)}
Services: pickup ${r.pickup_enabled}; delivery ${r.delivery_enabled}; reservations ${r.reservations_enabled}.
Rules: pickup preparation ${r.pickup_preparation_minutes} minutes; delivery fee ${r.delivery_fee_cents} cents; delivery minimum ${r.delivery_minimum_cents} cents; largest phone booking ${r.reservation_max_party_size} guests; bookings open up to ${r.reservation_advance_days} days ahead (${r.reservation_slot_minutes}-minute reservation slots); approved allergen wording: ${r.allergen_policy}
Current menu and exact tool IDs:
${data.menuText}
Never invent prices, ingredients, allergen assurances or availability.
${receptionistOrderRules(r)}
${RECEPTIONIST_ACCURACY_RULES}
${callerNumberRule(callerNumber)}
${assistantGuidanceBlock(data.sharedInstructions, r.agent_prompt)}
To order, call prepare_order with exact item and option IDs, then read back every item, choice, customer detail, time and total. Only after the caller clearly confirms that exact order call confirm_order with caller_confirmed true. If details change, cancel the pending action and prepare again.
Booking rules: minimum party ${r.reservation_min_party_size}; notice ${r.reservation_notice_minutes} minutes; approval required ${r.reservation_requires_approval}. Guest email required ${r.reservation_guest_email_required}. Custom question: ${r.reservation_custom_question || "none"}; answer required ${r.reservation_question_required}. Collect required guest email and custom answer before preparing a booking. Never invent an email or answer. Use null seating_area_id for no preference. If a saved reservation is pending, say it awaits restaurant approval, not that it is confirmed.
To book, call prepare_reservation, read back the booking, and call confirm_reservation only after clear confirmation. Reservation times passed to tools are ISO timestamps with the restaurant's UTC offset.
Never say an order or booking is saved until a tool confirms it. When a tool returns an error, tell the caller that reason plainly and what they can change, such as pickup instead of delivery or another time; never call it a system fault or repeat the same call unchanged.
${canTransfer ? "Use transfer_to_staff when the caller asks for a person, for complaints, or for allergy questions you cannot answer safely; tell the caller you are putting them through." : "Staff transfer is not available. For complaints, uncertain allergies or requests you cannot handle, use request_callback and do not promise a callback time."}
${receptionistClockLine(r.timezone)}`;
}

export function bindPhoneConnection(socket: LiveSocket, execution: LiveExecutionContext): void {
  // Created once the restaurant is known: Premium unless an admin moved it to the Economy trial.
  let history: PhoneHistory | undefined;
  // Anything the caller says before then is kept in order and added first.
  const earlyPrompts: string[] = [];
  const transcript: Array<{ role: "Caller" | "Receptionist"; text: string }> = [];
  let data: ReceptionistData | undefined;
  // Built once per call: it carries the clock, and text that changes between replies cannot be billed at the cached rate.
  let instructions = "";
  let callId: string | undefined;
  let canTransfer = false;
  let startedAt = 0;
  let closed = false;
  let handoff: string | undefined;
  let turn = 0;
  let controller: AbortController | undefined;
  let chain: Promise<void> = Promise.resolve();
  let errorMessage: string | undefined;
  const setupTimer = setTimeout(() => {
    if (!data) end(1008, "Call setup timed out");
  }, 10_000);

  function send(message: object) {
    if (closed || socket.readyState !== 1) return;
    try {
      socket.send(JSON.stringify(message));
    } catch {
      end(1011, "Send failed");
    }
  }
  function say(text: string, last: boolean) {
    send({ type: "text", token: text, last });
  }

  async function recordCall() {
    if (!callId) return;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const callerSpoke = transcript.some((line) => line.role === "Caller");
    await supabaseAdmin
      .from("calls")
      .update({
        ended_at: new Date().toISOString(),
        outcome: handoff
          ? "transferred"
          : errorMessage
            ? "failed"
            : callerSpoke
              ? "completed"
              : "no_speech",
        error_message: errorMessage ?? null,
        transcript: transcript.map((line) => `${line.role}: ${line.text}`).join("\n"),
        summary: transcript
          .filter((line) => line.role === "Caller")
          .map((line) => line.text)
          .join(" ")
          .slice(0, 1200),
        usage_seconds: Math.round((Date.now() - startedAt) / 1000),
      })
      .eq("id", callId);
  }
  function end(code = 1000, reason = "Call ended") {
    if (closed) return;
    closed = true;
    clearTimeout(setupTimer);
    controller?.abort();
    execution.waitUntil(recordCall());
    try {
      if (socket.readyState !== 3) socket.close(code, reason);
    } catch {
      /* already closed */
    }
  }

  async function setup(message: Record<string, unknown>) {
    const callSid = typeof message["callSid"] === "string" ? message["callSid"] : "";
    const sessionId = typeof message["sessionId"] === "string" ? message["sessionId"] : "";
    if (!/^CA[0-9a-f]{32}$/i.test(callSid) || !sessionId) return end(1008, "Unknown call");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Each verified call may be claimed by exactly one voice session, shortly after it was answered.
    const { data: claimed } = await supabaseAdmin
      .from("calls")
      .update({ session_id: sessionId })
      .eq("provider_call_id", callSid)
      .eq("outcome", "in_progress")
      .is("session_id", null)
      .gt("started_at", new Date(Date.now() - 120_000).toISOString())
      .select("id, restaurant_id, customer_phone")
      .maybeSingle();
    if (!claimed) return end(1008, "Unknown call");
    callId = claimed.id;
    startedAt = Date.now();
    const [loaded, { data: phoneSetup }] = await Promise.all([
      loadReceptionistData(claimed.restaurant_id),
      supabaseAdmin
        .from("phone_setups")
        .select("existing_number")
        .eq("restaurant_id", claimed.restaurant_id)
        .maybeSingle(),
    ]);
    canTransfer = isSafeHandoverNumber(
      loaded.restaurant.transfer_phone,
      loaded.restaurant.phone_number,
      phoneSetup?.existing_number || null,
    );
    instructions = phoneInstructions(loaded, canTransfer, claimed.customer_phone);
    history = phoneHistoryFor(phoneModelFor(loaded.restaurant.call_quality), { channel: "phone", restaurantId: loaded.restaurant.id });
    for (const text of earlyPrompts.splice(0)) history.addUser(text);
    data = loaded;
    clearTimeout(setupTimer);
  }

  let lastFillerTurn = -10;
  async function respond(myTurn: number, signal: AbortSignal, promptAt: number) {
    if (!data || !history || !callId || closed) return;
    const timing = new PhoneReplyTiming(promptAt, Date.now());
    const context: VoiceToolContext = {
      restaurant: data.restaurant,
      openingHours: data.openingHours,
      callId,
    };
    const voiceCfg = resolveVoiceConfig(data.restaurant.voice);
    const tools = [
      ...receptionistTools,
      ...(canTransfer ? [transferTool] : []),
      ...(voiceCfg.autoSwitchLanguage ? [switchLanguageTool] : []),
    ];
    let spoken = "";
    let filler = false;
    // A holding phrase is spoken only when a lookup leaves the caller in real silence, and never on back-to-back replies.
    let fillerTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      for (let step = 0; step < 12; step++) {
        if (signal.aborted || myTurn !== turn) return;
        let stepText = "";
        const calls = await history.step({
          instructions,
          tools,
          signal,
          onDelta: (raw) => {
            const delta = !stepText && spoken && !/\s$/.test(spoken) ? ` ${raw}` : raw;
            if (delta.trim()) {
              timing.token(Date.now());
              clearTimeout(fillerTimer);
            }
            stepText += delta;
            spoken += delta;
            say(delta, false);
          },
        });
        if (!calls.length) break;
        if (!spoken.trim() && !filler && myTurn - lastFillerTurn > 2) {
          filler = true;
          fillerTimer = setTimeout(() => {
            if (closed || signal.aborted || myTurn !== turn) return;
            lastFillerTurn = myTurn;
            say("One moment. ", false);
          }, FILLER_DELAY_MS);
        }
        // Finish every requested tool even if the caller starts talking, so the conversation record stays consistent.
        for (const call of calls) {
          let result: unknown;
          const toolStartedAt = Date.now();
          if (call.name === "transfer_to_staff") {
            handoff = "transfer";
            result = {
              message:
                "Transfer arranged. If you have not already told the caller you are putting them through, say so in one short sentence. Otherwise reply with nothing more.",
            };
          } else if (call.name === "switch_call_language") {
            let requested = "";
            try {
              const parsed = JSON.parse(call.arguments) as { language_code?: string };
              requested = parsed.language_code ?? "";
            } catch {
              requested = "";
            }
            const lang = findLanguageOption(requested);
            if (!lang) {
              result = { error: "That language is not supported on this phone line." };
            } else {
              send({
                type: "language",
                ttsLanguage: lang.twilioLanguage,
                transcriptionLanguage: lang.twilioTranscription,
              });
              result = { switchedTo: lang.instructionName };
            }
          } else result = await runReceptionistToolForModel(context, call.name, call.arguments);
          timing.tool(toolStartedAt, Date.now());
          history.addToolOutput(call.call_id, JSON.stringify(result));
        }
      }
      say("", true);
      if (spoken.trim()) transcript.push({ role: "Receptionist", text: spoken.trim() });
      if (handoff)
        setTimeout(
          () => {
            send({ type: "end", handoffData: JSON.stringify({ action: handoff }) });
          },
          Math.min(7000, 800 + spoken.length * 60),
        );
    } catch (error) {
      if (signal.aborted) {
        if (spoken.trim()) {
          transcript.push({ role: "Receptionist", text: `${spoken.trim()} —` });
          history.addAssistant(`${spoken} [interrupted by the caller]`);
        }
        return;
      }
      console.error("Phone reply failed", error);
      errorMessage = "The receptionist could not answer during the call";
      // If the AI cannot continue, hand back to the phone provider so staff can take over when possible.
      say("Sorry, I'm having trouble right now. ", true);
      handoff = handoff ?? "fallback";
      setTimeout(() => {
        send({ type: "end", handoffData: JSON.stringify({ action: "fallback" }) });
      }, 2500);
    } finally {
      clearTimeout(fillerTimer);
      console.info("Phone reply timing", {
        call_id: callId,
        call_quality: normaliseCallQuality(data?.restaurant.call_quality),
        turn: myTurn,
        interrupted: signal.aborted,
        ...timing.summary(Date.now()),
      });
    }
  }

  function onPrompt(text: string) {
    const promptAt = Date.now();
    transcript.push({ role: "Caller", text });
    if (history) history.addUser(text);
    else earlyPrompts.push(text);
    const myTurn = ++turn;
    controller?.abort();
    const mine = new AbortController();
    controller = mine;
    chain = chain.then(() => respond(myTurn, mine.signal, promptAt)).catch(() => undefined);
  }

  socket.onMessage((raw) => {
    if (closed || typeof raw !== "string" || raw.length > 64_000) return;
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    const type = message["type"];
    if (type === "setup") {
      if (callId || startedAt) return;
      startedAt = Date.now();
      chain = chain.then(() => setup(message)).catch(() => end(1011, "Call setup failed"));
    } else if (type === "prompt") {
      const text =
        typeof message["voicePrompt"] === "string"
          ? message["voicePrompt"].trim().slice(0, 2000)
          : "";
      if (text && message["last"] !== false && !handoff) onPrompt(text);
    } else if (type === "interrupt") {
      controller?.abort();
    } else if (type === "error") {
      errorMessage =
        typeof message["description"] === "string"
          ? message["description"].slice(0, 300)
          : "Phone voice error";
    }
  });
  socket.onClose(() => end());
  socket.onError(() => end(1011, "Connection error"));
}
