import { RECORDING_MAX_BYTES } from "@/lib/call-recording-rules";

const GHL_API_BASE = "https://services.leadconnectorhq.com";
const GHL_VOICE_VERSION = "v3";
const GHL_CONVERSATIONS_VERSION = "2021-04-15";

export type GhlVoiceCallLog = {
  id: string;
  contactId: string | null;
  fromNumber: string | null;
  createdAt: string | null;
  durationSeconds: number | null;
  summary: string;
  transcript: string;
  messageId: string | null;
};

export type GhlChatMessage = {
  id: string;
  body: string;
  direction: string;
  messageType: string;
  dateAdded: string;
};

export type GhlChatTranscriptResult = {
  conversationId: string;
  transcript: string;
  summary: string;
  messageCount: number;
};

function phoneTail(raw: string | null | undefined): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length >= 8 ? digits.slice(-8) : digits;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function extractVoiceAiLogDetails(raw: unknown): GhlVoiceCallLog | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = asNullableString(obj["id"] ?? obj["_id"]);
  if (!id) return null;

  return {
    id,
    contactId: asNullableString(obj["contactId"]),
    fromNumber: asNullableString(obj["fromNumber"] ?? obj["toNumber"]),
    createdAt: asNullableString(obj["createdAt"] ?? obj["startedAt"]),
    durationSeconds: asFiniteNumber(obj["duration"]),
    summary: asString(obj["summary"]).trim(),
    transcript: asString(obj["transcript"]).trim(),
    messageId: asNullableString(obj["messageId"]),
  };
}

export function matchRecentVoiceCallLog(
  rawLogs: unknown[],
  input: {
    providerCallId?: string | null | undefined;
    customerPhone?: string | null | undefined;
    startedAt?: string | null | undefined;
  },
): GhlVoiceCallLog | null {
  const parsed = rawLogs
    .map(extractVoiceAiLogDetails)
    .filter((entry): entry is GhlVoiceCallLog => entry !== null);
  if (!parsed.length) return null;

  const targetId = input.providerCallId?.trim();
  if (targetId) {
    const exact = parsed.find((entry) => entry.id === targetId);
    if (exact) return exact;
  }

  const needleTail = phoneTail(input.customerPhone);
  const startedMs = input.startedAt ? new Date(input.startedAt).getTime() : NaN;
  const windowMs = 30 * 60_000;

  const candidates = parsed.filter((entry) => {
    if (needleTail && phoneTail(entry.fromNumber) !== needleTail) return false;
    if (Number.isFinite(startedMs) && entry.createdAt) {
      const createdMs = new Date(entry.createdAt).getTime();
      if (Number.isFinite(createdMs) && Math.abs(createdMs - startedMs) > windowMs) {
        return false;
      }
    }
    return true;
  });

  if (!candidates.length) return null;

  candidates.sort((a, b) => {
    const aMs = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bMs = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (Number.isFinite(startedMs)) {
      return Math.abs(aMs - startedMs) - Math.abs(bMs - startedMs);
    }
    return bMs - aMs;
  });
  return candidates[0] ?? null;
}

export function extractChatMessagesPage(rawPayload: unknown): {
  messages: GhlChatMessage[];
  nextPage: boolean;
  lastMessageId: string | null;
} {
  if (!rawPayload || typeof rawPayload !== "object" || Array.isArray(rawPayload)) {
    return { messages: [], nextPage: false, lastMessageId: null };
  }
  const root = rawPayload as Record<string, unknown>;
  const container =
    root["messages"] && typeof root["messages"] === "object" && !Array.isArray(root["messages"])
      ? (root["messages"] as Record<string, unknown>)
      : root;
  const nested = Array.isArray(container["messages"])
    ? container["messages"]
    : Array.isArray(root["messages"])
      ? root["messages"]
      : [];

  const messages = nested
    .map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
      const obj = entry as Record<string, unknown>;
      const body = asString(obj["body"] ?? obj["message"] ?? obj["text"]).trim();
      const messageType = asString(obj["messageType"] ?? obj["type"]);
      if (!body || messageType === "TYPE_CALL" || messageType.startsWith("TYPE_ACTIVITY")) {
        return null;
      }
      return {
        id: asString(obj["id"]),
        body,
        direction: asString(obj["direction"]).toLowerCase(),
        messageType,
        dateAdded: asString(obj["dateAdded"]),
      };
    })
    .filter((item): item is GhlChatMessage => item !== null);

  return {
    messages,
    nextPage: container["nextPage"] === true,
    lastMessageId: asNullableString(container["lastMessageId"]),
  };
}

export function extractChatMessages(rawPayload: unknown): GhlChatMessage[] {
  return extractChatMessagesPage(rawPayload).messages;
}

export function formatGhlChatMessagesTranscript(
  messages: GhlChatMessage[],
  options?: { startedAt?: string | null | undefined },
): { transcript: string; summary: string; messageCount: number } {
  const startedMs = options?.startedAt ? new Date(options.startedAt).getTime() : NaN;
  const windowMs = 12 * 60 * 60_000;

  let scoped = messages;
  if (Number.isFinite(startedMs)) {
    const inWindow = messages.filter((m) => {
      const msgMs = m.dateAdded ? new Date(m.dateAdded).getTime() : NaN;
      return Number.isFinite(msgMs) && Math.abs(msgMs - startedMs) <= windowMs;
    });
    if (inWindow.length > 0) scoped = inWindow;
  }

  const chronological = [...scoped].sort((a, b) => {
    const aMs = a.dateAdded ? new Date(a.dateAdded).getTime() : 0;
    const bMs = b.dateAdded ? new Date(b.dateAdded).getTime() : 0;
    return aMs - bMs;
  });

  const limited = chronological.slice(-500);
  const lines = limited.map((m) => {
    const speaker = m.direction === "outbound" ? "Assistant" : "Visitor";
    return `${speaker}: ${m.body}`;
  });
  const lastAssistant = [...limited].reverse().find((m) => m.direction === "outbound");
  const summary = lastAssistant
    ? `Web chat (${limited.length} messages) — ${lastAssistant.body.slice(0, 200)}`
    : limited.length > 0
      ? `Web chat (${limited.length} messages)`
      : "";

  return {
    transcript: lines.join("\n"),
    summary,
    messageCount: limited.length,
  };
}

async function ghlApiJson(
  path: string,
  options: { token: string; version: string; fetchImpl?: typeof fetch | undefined },
): Promise<unknown> {
  const doFetch = options.fetchImpl ?? fetch;
  const response = await doFetch(`${GHL_API_BASE}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${options.token}`,
      Version: options.version,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    const hint = text.slice(0, 200).trim();
    throw new Error(
      `GHL REST API ${response.status}${hint ? `: ${hint}` : " — verify Location ID, Private Integration Token, and scopes."}`,
    );
  }
  return response.json();
}

export async function testGhlPrivateIntegration(input: {
  locationId: string;
  token: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true; recentLogCount: number }> {
  const locationId = input.locationId.trim();
  const token = input.token.trim();
  if (!locationId || !token) {
    throw new Error("Enter both a GHL Sub-Account Location ID and Private Integration Token.");
  }

  const json = await ghlApiJson(
    `/voice-ai/dashboard/call-logs?locationId=${encodeURIComponent(locationId)}&pageSize=1`,
    { token, version: GHL_VOICE_VERSION, fetchImpl: input.fetchImpl },
  );
  const obj =
    json && typeof json === "object" && !Array.isArray(json)
      ? (json as Record<string, unknown>)
      : {};
  const list = Array.isArray(obj["callLogs"])
    ? obj["callLogs"]
    : Array.isArray(obj["logs"])
      ? obj["logs"]
      : Array.isArray(obj["data"])
        ? obj["data"]
        : [];
  return { ok: true, recentLogCount: list.length };
}

export async function fetchGhlVoiceCallLog(input: {
  locationId: string;
  token: string;
  callId?: string | null;
  customerPhone?: string | null;
  startedAt?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<GhlVoiceCallLog | null> {
  const locationId = input.locationId.trim();
  const token = input.token.trim();
  const cleanCallId = input.callId?.trim();

  if (cleanCallId) {
    try {
      const single = await ghlApiJson(
        `/voice-ai/dashboard/call-logs/${encodeURIComponent(cleanCallId)}?locationId=${encodeURIComponent(locationId)}`,
        { token, version: GHL_VOICE_VERSION, fetchImpl: input.fetchImpl },
      );
      const unwrapped =
        single &&
        typeof single === "object" &&
        !Array.isArray(single) &&
        "callLog" in (single as Record<string, unknown>)
          ? (single as Record<string, unknown>)["callLog"]
          : single;
      const parsed = extractVoiceAiLogDetails(unwrapped);
      if (parsed) return parsed;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (!message.includes("404") && !message.includes("400")) {
        throw error;
      }
    }
  }

  const listJson = await ghlApiJson(
    `/voice-ai/dashboard/call-logs?locationId=${encodeURIComponent(locationId)}&pageSize=20`,
    { token, version: GHL_VOICE_VERSION, fetchImpl: input.fetchImpl },
  );
  const obj =
    listJson && typeof listJson === "object" && !Array.isArray(listJson)
      ? (listJson as Record<string, unknown>)
      : {};
  const rawLogs = Array.isArray(obj["callLogs"])
    ? obj["callLogs"]
    : Array.isArray(obj["logs"])
      ? obj["logs"]
      : Array.isArray(obj["data"])
        ? obj["data"]
        : [];

  return matchRecentVoiceCallLog(rawLogs, {
    providerCallId: cleanCallId,
    customerPhone: input.customerPhone,
    startedAt: input.startedAt,
  });
}

export async function fetchGhlRecordingAudio(input: {
  locationId: string;
  messageId: string;
  token: string;
  fetchImpl?: typeof fetch;
}): Promise<{ buffer: Buffer; contentType: string }> {
  const doFetch = input.fetchImpl ?? fetch;
  const url = `${GHL_API_BASE}/conversations/messages/${encodeURIComponent(input.messageId)}/locations/${encodeURIComponent(input.locationId)}/recording`;
  const response = await doFetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${input.token}`,
      Version: GHL_VOICE_VERSION,
    },
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new Error(`Could not fetch recording from GHL (${response.status}).`);
  }

  const lengthHeader = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(lengthHeader) && lengthHeader > RECORDING_MAX_BYTES) {
    throw new Error("Recording exceeds the maximum supported audio size.");
  }

  const rawType = (response.headers.get("content-type") ?? "audio/wav").toLowerCase();
  const contentType = rawType.startsWith("audio/")
    ? rawType.split(";")[0] || "audio/wav"
    : "audio/wav";
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.byteLength || buffer.byteLength > RECORDING_MAX_BYTES) {
    throw new Error("Recording audio returned by GHL was empty or too large.");
  }

  return { buffer, contentType };
}

export async function fetchGhlChatThreadTranscript(input: {
  locationId: string;
  token: string;
  contactId?: string | null;
  customerPhone?: string | null;
  startedAt?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<GhlChatTranscriptResult | null> {
  const locationId = input.locationId.trim();
  const token = input.token.trim();
  const searchParams = new URLSearchParams({ locationId });

  if (input.contactId?.trim()) {
    searchParams.set("contactId", input.contactId.trim());
  } else if (input.customerPhone?.trim()) {
    searchParams.set("query", input.customerPhone.trim());
  } else {
    return null;
  }

  const searchJson = await ghlApiJson(`/conversations/search?${searchParams.toString()}`, {
    token,
    version: GHL_CONVERSATIONS_VERSION,
    fetchImpl: input.fetchImpl,
  });
  const searchObj =
    searchJson && typeof searchJson === "object" && !Array.isArray(searchJson)
      ? (searchJson as Record<string, unknown>)
      : {};
  const conversations = Array.isArray(searchObj["conversations"]) ? searchObj["conversations"] : [];
  const candidates = conversations
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
    .map((conv) => ({
      id: asNullableString(conv["id"]),
      type: asString(conv["type"] || conv["lastMessageType"]).toUpperCase(),
    }))
    .filter((c): c is { id: string; type: string } => Boolean(c.id));

  candidates.sort((a, b) => {
    const aChat = a.type.includes("CHAT") ? 1 : 0;
    const bChat = b.type.includes("CHAT") ? 1 : 0;
    return bChat - aChat;
  });

  const conversationId = candidates[0]?.id ?? null;
  if (!conversationId) return null;

  const collected: GhlChatMessage[] = [];
  const seenIds = new Set<string>();
  let cursor: string | null = null;

  for (let page = 0; page < 5; page += 1) {
    const query = new URLSearchParams({ limit: "100" });
    if (cursor) query.set("lastMessageId", cursor);

    const messagesJson = await ghlApiJson(
      `/conversations/${encodeURIComponent(conversationId)}/messages?${query.toString()}`,
      { token, version: GHL_CONVERSATIONS_VERSION, fetchImpl: input.fetchImpl },
    );
    const pageResult = extractChatMessagesPage(messagesJson);
    for (const msg of pageResult.messages) {
      if (msg.id && seenIds.has(msg.id)) continue;
      if (msg.id) seenIds.add(msg.id);
      collected.push(msg);
    }
    if (!pageResult.nextPage || !pageResult.lastMessageId || pageResult.lastMessageId === cursor) {
      break;
    }
    cursor = pageResult.lastMessageId;
  }

  if (!collected.length) return null;

  const formatted = formatGhlChatMessagesTranscript(collected, {
    startedAt: input.startedAt,
  });
  if (!formatted.transcript) return null;

  return {
    conversationId,
    ...formatted,
  };
}
