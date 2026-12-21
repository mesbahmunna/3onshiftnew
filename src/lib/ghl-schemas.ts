import { z } from "zod";
import { orderTimestampSchema } from "@/lib/voice-tools";

export type GhlChannel = "phone" | "web_call" | "web_chat";

const CHANNEL_ALIASES: Record<string, GhlChannel> = {
  phone: "phone",
  voice: "phone",
  ghl_voice: "phone",
  web_call: "web_call",
  "web-call": "web_call",
  "web call": "web_call",
  webcall: "web_call",
  ghl_web_call: "web_call",
  web_chat: "web_chat",
  "web-chat": "web_chat",
  "web chat": "web_chat",
  webchat: "web_chat",
  chat: "web_chat",
  ghl_web_chat: "web_chat",
};

export function hasExplicitGhlChannel(rawBody: unknown): boolean {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) return false;
  const raw = (rawBody as Record<string, unknown>)["channel"];
  return typeof raw === "string" && raw.trim().length > 0;
}

const ghlChannelSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return "phone";
    if (typeof value === "string") {
      const trimmed = value.trim().toLowerCase();
      if (!trimmed) return "phone";
      return CHANNEL_ALIASES[trimmed] ?? value;
    }
    return value;
  },
  z.enum(["phone", "web_call", "web_chat"]),
);

function isNullLikeString(value: string): boolean {
  const lower = value.trim().toLowerCase();
  return lower === "" || lower === "null" || lower === "undefined";
}

function blankToUndefined<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((value) => {
    if (value === null || value === undefined) return undefined;
    if (typeof value === "string" && isNullLikeString(value)) return undefined;
    return value;
  }, schema.optional());
}

function blankToNull<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "string" && isNullLikeString(value)) return null;
    return value;
  }, schema.nullable().optional());
}

function asapOrTimestamp() {
  return z.preprocess((value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "string") {
      const lower = value.trim().toLowerCase();
      if (
        !lower ||
        lower === "null" ||
        lower === "undefined" ||
        lower === "asap" ||
        lower === "now" ||
        lower === "none"
      ) {
        return null;
      }
    }
    return value;
  }, orderTimestampSchema.nullable().optional());
}

function cleanStringArray(itemSchema: z.ZodString, splitCommas = false) {
  return z.preprocess((value) => {
    if (value === null || value === undefined) return undefined;
    let list: unknown = value;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (isNullLikeString(trimmed) || trimmed === "none") return undefined;
      if (trimmed.startsWith("[")) {
        try {
          list = JSON.parse(trimmed);
        } catch {
          list = splitCommas ? trimmed.split(",") : [trimmed];
        }
      } else {
        list = splitCommas ? trimmed.split(",") : [trimmed];
      }
    }
    if (Array.isArray(list)) {
      const cleaned = list
        .map((v) => (typeof v === "string" ? v.trim() : v))
        .filter(
          (v) =>
            v !== "" &&
            v !== null &&
            v !== undefined &&
            !(typeof v === "string" && isNullLikeString(v)),
        );
      return cleaned.length > 0 ? cleaned : undefined;
    }
    return value;
  }, z.array(itemSchema).optional());
}

const ghlOrderItemSchema = z.object({
  menu_item_id: blankToUndefined(z.string().uuid()),
  item_name: blankToUndefined(z.string().trim().min(1).max(200)),
  quantity: blankToUndefined(z.coerce.number().int().min(1).max(50)).transform((v) => v ?? 1),
  option_ids: cleanStringArray(z.string().uuid()),
  option_names: cleanStringArray(z.string().trim().min(1).max(200), true),
  notes: blankToUndefined(z.string().trim().max(500)),
});

const rawGhlAvailabilitySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("order"),
    order_type: z.enum(["pickup", "delivery"]),
    requested_at: asapOrTimestamp().transform((v) => v ?? null),
  }),
  z.object({
    mode: z.literal("reservation"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    party_size: blankToUndefined(z.coerce.number().int().min(1).max(100)).transform((v) => v ?? 2),
    seating_area_id: blankToUndefined(z.string().uuid()),
  }),
]);

export const ghlAvailabilitySchema = z.preprocess((raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const obj = { ...(raw as Record<string, unknown>) };
  const rawMode = typeof obj["mode"] === "string" ? obj["mode"].trim().toLowerCase() : "";
  const rawDate = typeof obj["date"] === "string" ? obj["date"].trim() : "";

  if (!rawMode) {
    obj["mode"] = rawDate ? "reservation" : "order";
  } else {
    obj["mode"] = rawMode;
  }

  const rawOrderType =
    typeof obj["order_type"] === "string" ? obj["order_type"].trim().toLowerCase() : "";
  if (obj["mode"] === "order") {
    obj["order_type"] = rawOrderType || "pickup";
  }
  if (obj["mode"] === "reservation" && (obj["party_size"] === 0 || obj["party_size"] === "0")) {
    obj["party_size"] = undefined;
  }
  return obj;
}, rawGhlAvailabilitySchema);

export const ghlOrderSchema = z.object({
  order_type: z.enum(["pickup", "delivery"]),
  customer_name: z.string().trim().min(1).max(120),
  customer_phone: z.string().trim().min(6).max(30),
  requested_at: asapOrTimestamp(),
  delivery_address: blankToUndefined(z.string().trim().max(300)),
  delivery_suburb: blankToUndefined(z.string().trim().max(120)),
  delivery_postcode: blankToUndefined(z.string().trim().max(10)),
  notes: blankToUndefined(z.string().trim().max(1000)),
  call_id: blankToUndefined(z.string().trim().max(120)),
  caller_phone: blankToUndefined(z.string().trim().max(30)),
  channel: ghlChannelSchema,
  items: z.preprocess((value) => {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
        try {
          const parsed = JSON.parse(trimmed) as unknown;
          return Array.isArray(parsed) ? parsed : [parsed];
        } catch {
          return value;
        }
      }
    }
    return value;
  }, z.array(ghlOrderItemSchema).min(1).max(50)),
});

export const ghlReservationSchema = z.object({
  customer_name: z.string().trim().min(1).max(120),
  customer_phone: z.string().trim().min(6).max(30),
  reservation_start: z.string().datetime({ offset: true }),
  party_size: z.coerce.number().int().min(1).max(100),
  customer_email: z.preprocess(
    (v) => (v === null || v === undefined ? "" : v),
    z.string().trim().email().max(200).or(z.literal("")),
  ),
  custom_answer: blankToUndefined(z.string().trim().max(1000)),
  seating_area_id: blankToNull(z.string().uuid()),
  notes: blankToUndefined(z.string().trim().max(1000)),
  call_id: blankToUndefined(z.string().trim().max(120)),
  caller_phone: blankToUndefined(z.string().trim().max(30)),
  channel: ghlChannelSchema,
});

export const ghlCallbackSchema = z.object({
  customer_name: blankToUndefined(z.string().trim().max(120)),
  customer_phone: z.string().trim().min(6).max(30),
  reason: z.string().trim().min(2).max(1000),
  call_id: blankToUndefined(z.string().trim().max(120)),
  caller_phone: blankToUndefined(z.string().trim().max(30)),
  channel: ghlChannelSchema,
});

export const ghlCallLogSchema = z.object({
  call_id: blankToUndefined(z.string().trim().max(120)),
  customer_phone: blankToUndefined(z.string().trim().max(30)),
  transcript: z.preprocess((v) => (v === null || v === undefined ? "" : v), z.string().max(50_000)),
  summary: z.preprocess((v) => (v === null || v === undefined ? "" : v), z.string().max(4000)),
  recording_url: blankToUndefined(
    z
      .string()
      .trim()
      .url()
      .max(1000)
      .refine((value) => value.toLowerCase().startsWith("https://"), {
        message: "recording_url must start with https://",
      }),
  ),
  outcome: blankToUndefined(z.enum(["completed", "transferred", "missed", "failed"])).transform(
    (v) => v ?? "completed",
  ),
  usage_seconds: blankToUndefined(z.coerce.number().int().min(0).max(86400)).transform(
    (v) => v ?? 0,
  ),
  started_at: blankToUndefined(z.string().datetime({ offset: true })),
  ended_at: blankToUndefined(z.string().datetime({ offset: true })),
  channel: ghlChannelSchema,
});
