// Client-safe phone setup rules shared by the Phone tab, server functions and call handlers.

function resolvePublicOrigin(): string {
  const viteUrl =
    typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env["VITE_APP_URL"] as string | undefined)
      : undefined;
  const serverUrl =
    typeof process !== "undefined" && process.env
      ? process.env["APP_URL"] ||
        (process.env["VERCEL_PROJECT_PRODUCTION_URL"]
          ? `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`
          : undefined) ||
        (process.env["VERCEL_URL"] ? `https://${process.env["VERCEL_URL"]}` : undefined)
      : undefined;
  const raw = (viteUrl || serverUrl || "https://3onshiftnew.vercel.app").trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

// Stable published address the phone provider calls; configured via APP_URL / VITE_APP_URL or Vercel domain.
export const PHONE_PUBLIC_ORIGIN = resolvePublicOrigin();
export const PHONE_VOICE_PATH = "/api/public/phone/voice";
export const PHONE_AFTER_PATH = "/api/public/phone/after";
export const PHONE_RELAY_PATH = "/api/public/phone/relay";
export const PHONE_LIVE_RELAY_PATH = "/api/public/phone/live-relay";
export const PHONE_OPENAI_INCOMING_PATH = "/api/public/phone/openai-incoming";
export const PHONE_TOOLS_PATH = "/api/public/phone/tools";

export const CHECK_STATUSES = [
  "not_started",
  "details_needed",
  "submitted",
  "under_review",
  "approved",
  "changes_needed",
  "rejected",
] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];
export const CHECK_STATUS_LABELS: Record<CheckStatus, string> = {
  not_started: "Not started",
  details_needed: "Details needed",
  submitted: "Submitted",
  under_review: "Under review",
  approved: "Approved",
  changes_needed: "Changes needed",
  rejected: "Rejected",
};

/** Australian numbers in international form (+61…), or null when the input is not a usable Australian number. */
export function normaliseAuNumber(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, "");
  let national: string;
  if (/^\+61\d+$/.test(digits)) national = digits.slice(3).replace(/^0/, "");
  else if (/^0\d+$/.test(digits)) national = digits.slice(1);
  else if (/^1[38]00\d{6}$/.test(digits) || /^13\d{4}$/.test(digits)) return `+61${digits}`;
  else return null;
  return /^[2-478]\d{8}$/.test(national) ? `+61${national}` : null;
}

export function formatAuNumber(e164: string): string {
  const match = /^\+61(\d)(\d{4})(\d{4})$/.exec(e164);
  if (!match) return e164;
  return match[1] === "4"
    ? `0${match[1]}${match[2]!.slice(0, 2)} ${match[2]!.slice(2)}${match[3]!.slice(0, 1)} ${match[3]!.slice(1)}`
    : `(0${match[1]}) ${match[2]} ${match[3]}`;
}

/**
 * A staff handover number must never ring back into the AI: not the AI number itself,
 * and not the public number that is forwarded to it.
 */
export function isSafeHandoverNumber(
  handover: string,
  aiNumber: string | null,
  forwardedNumber: string | null,
): boolean {
  const target = normaliseAuNumber(handover);
  if (!target) return false;
  if (aiNumber && normaliseAuNumber(aiNumber) === target) return false;
  if (forwardedNumber && normaliseAuNumber(forwardedNumber) === target) return false;
  return true;
}

/** Buying a number outside existing inventory still requires provider approval and accepted cost terms. */
export function canActivateNumber(
  setup: { check_status: string; number_choice: string | null },
  costsAccepted: boolean,
  alreadyAssigned: boolean,
): { ok: true } | { ok: false; reason: string } {
  if (alreadyAssigned) return { ok: false, reason: "This restaurant already has an AI number" };
  if (!setup.number_choice) return { ok: false, reason: "Choose how guests will call first" };
  if (setup.check_status !== "approved")
    return {
      ok: false,
      reason: "The business check must be approved before a number can be activated",
    };
  if (!costsAccepted) return { ok: false, reason: "Accept the cost terms before activating" };
  return { ok: true };
}

/** Already-active inventory needs no additional restaurant check, for forwarding or direct calls. */
export function canUseReadyNumber(
  numberChoice: string | null,
  costsAccepted: boolean,
  alreadyAssigned: boolean,
): { ok: true } | { ok: false; reason: string } {
  if (alreadyAssigned) return { ok: false, reason: "This restaurant already has an AI number" };
  if (numberChoice !== null && numberChoice !== "keep" && numberChoice !== "new")
    return { ok: false, reason: "Choose how guests will call first" };
  if (!costsAccepted) return { ok: false, reason: "Accept the cost terms before activating" };
  return { ok: true };
}

/** ABNs and ACNs carry a check digit, so a mistyped number is caught before it is sent for checking. */
export function isValidBusinessNumber(input: string): boolean {
  const digits = input.replace(/\s/g, "");
  if (/^\d{11}$/.test(digits)) {
    const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
    const sum = weights.reduce(
      (total, weight, index) => total + weight * (Number(digits[index]) - (index === 0 ? 1 : 0)),
      0,
    );
    return sum % 89 === 0;
  }
  if (/^\d{9}$/.test(digits)) {
    const sum = [8, 7, 6, 5, 4, 3, 2, 1].reduce(
      (total, weight, index) => total + weight * Number(digits[index]),
      0,
    );
    return (10 - (sum % 11)) % 10 === Number(digits[8]);
  }
  return false;
}

export type ConnectionCheck = {
  label: string;
  status: "ok" | "problem" | "unknown";
  detail: string;
};
/**
 * Owner-facing connection test. `numberFound` is null when the phone service could not be asked,
 * and `liveStatus` is the HTTP status the published call address gave an unsigned request (403 = online and guarded).
 */
export function connectionChecks(input: {
  serviceReady: boolean;
  numberFound: boolean | null;
  answerAddress: string | null;
  expectedAddress: string;
  liveStatus: number | null;
  callReceived: boolean;
}): ConnectionCheck[] {
  const service: ConnectionCheck = input.serviceReady
    ? {
        label: "Phone service",
        status: "ok",
        detail: "3onShift is connected to the phone service.",
      }
    : {
        label: "Phone service",
        status: "problem",
        detail: "3onShift's phone service isn't fully connected. Contact 3onShift.",
      };
  const number: ConnectionCheck =
    input.numberFound === null
      ? {
          label: "AI number",
          status: "unknown",
          detail:
            "We couldn't reach the phone service to check your number. Try again in a minute.",
        }
      : !input.numberFound
        ? {
            label: "AI number",
            status: "problem",
            detail: "This number is no longer active in the phone service. Contact 3onShift.",
          }
        : input.answerAddress !== input.expectedAddress
          ? {
              label: "AI number",
              status: "problem",
              detail: "The number isn't pointed at your receptionist. Contact 3onShift.",
            }
          : {
              label: "AI number",
              status: "ok",
              detail: "Active and pointed at your receptionist.",
            };
  const online: ConnectionCheck =
    input.liveStatus === 403
      ? {
          label: "Receptionist online",
          status: "ok",
          detail: "Your receptionist is online and ready to answer.",
        }
      : input.liveStatus === 404
        ? {
            label: "Receptionist online",
            status: "problem",
            detail: "3onShift isn't published yet, so calls have nowhere to go.",
          }
        : {
            label: "Receptionist online",
            status: "unknown",
            detail: "We couldn't confirm the receptionist is online. Try again in a minute.",
          };
  const calls: ConnectionCheck = input.callReceived
    ? {
        label: "Calls arriving",
        status: "ok",
        detail: "A phone call has reached your receptionist.",
      }
    : {
        label: "Calls arriving",
        status: "unknown",
        detail:
          "No call has reached 3onShift yet. Call the number, then test again. If the call goes silent or cuts off, the number's voice settings in the phone service are saved under a region that isn't active.",
      };
  return [service, number, online, calls];
}

export const REQUIRED_BUSINESS_FIELDS = [
  "legal_name",
  "business_number",
  "business_address",
  "representative_name",
  "representative_email",
] as const;
export function missingBusinessDetails(
  setup: Record<(typeof REQUIRED_BUSINESS_FIELDS)[number], string>,
): string[] {
  const labels = {
    legal_name: "Legal business name",
    business_number: "ABN or ACN",
    business_address: "Business street address",
    representative_name: "Authorised representative",
    representative_email: "Representative email",
  };
  const missing = REQUIRED_BUSINESS_FIELDS.filter((field) => !setup[field].trim()).map(
    (field) => labels[field],
  );
  if (setup.business_number.trim() && !isValidBusinessNumber(setup.business_number))
    missing.push("A valid 11-digit ABN or 9-digit ACN");
  if (/\bp\.?\s?o\.?\s?box\b/i.test(setup.business_address))
    missing.push("A street address (not a PO Box)");
  return missing;
}

export function xmlEscape(value: string): string {
  return value.replace(
    /[<>&'"]/g,
    (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char]!,
  );
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Twilio request signature: HMAC-SHA1 over the URL followed by each form field name and value, sorted by name. */
export async function twilioSignature(
  authToken: string,
  url: string,
  params: Record<string, string>,
): Promise<string> {
  const data =
    url +
    Object.keys(params)
      .sort()
      .map((key) => key + params[key])
      .join("");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(authToken),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  return toBase64(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data))),
  );
}

export async function isValidTwilioSignature(
  authToken: string,
  signature: string | null,
  urls: string[],
  params: Record<string, string>,
): Promise<boolean> {
  if (!authToken || !signature) return false;
  for (const url of urls) {
    const expected = await twilioSignature(authToken, url, params);
    if (expected.length !== signature.length) continue;
    let difference = 0;
    for (let index = 0; index < expected.length; index++)
      difference |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
    if (difference === 0) return true;
  }
  return false;
}

export type ForwardingGuide = {
  steps: string[];
  turnOff: string;
  note: string;
  dialCode: string | null;
};
/**
 * Only standard mobile-network codes are shown as dial codes. Landline and hosted services differ
 * by carrier and plan, so those get a request the owner can send to their phone company instead.
 */
export function forwardingGuide(
  serviceType: string,
  mode: string,
  aiNumber: string,
): ForwardingGuide {
  const local = aiNumber.replace(/^\+61/, "0");
  if (serviceType === "mobile") {
    const code = mode === "all" ? "**21*" : "**61*";
    const off = mode === "all" ? "##21#" : "##61#";
    return {
      steps: [
        `On the restaurant mobile, open the phone keypad.`,
        `Dial ${code}${local}# and press call.`,
        `Wait for the on-screen confirmation that forwarding is on.`,
      ],
      turnOff: `Dial ${off} and press call to turn this forwarding off. Dial ##002# to turn all forwarding off.`,
      dialCode: `${code}${local}#`,
      note: "These are the standard mobile network codes. If your carrier shows an error, use its app or call its support and ask for call forwarding to the AI number.",
    };
  }
  return {
    steps: [
      `Contact your phone company or open your phone system's admin page.`,
      `Ask for ${mode === "all" ? "all calls" : "unanswered and busy calls"} to be forwarded to ${local}.`,
      `Ask how to turn the forwarding off again and keep that note handy.`,
    ],
    turnOff:
      "Ask your phone company to remove the forwarding, or switch it off in your phone system's admin page.",
    dialCode: null,
    note: "Landline and business phone systems use different steps for each carrier and plan, so we don't show dial codes that might be wrong for yours.",
  };
}

export function forwardingRequestText(
  restaurantName: string,
  publicNumber: string,
  mode: string,
  aiNumber: string,
): string {
  return `Hi, I'm the account holder for ${restaurantName} (${publicNumber || "our main number"}). Please set up call forwarding so that ${mode === "all" ? "all calls" : "calls that are unanswered or busy"} go to ${aiNumber.replace(/^\+61/, "0")}. Please also tell me how to turn this forwarding off, and whether any forwarding charges apply.`;
}

/** The owner's greeting is spoken as written; the assistant still says it is an AI when a caller asks. */
export function phoneGreeting(restaurantName: string, greeting: string): string {
  return greeting.trim() || `Thanks for calling ${restaurantName}. How can I help you today?`;
}

/** True when the call never reached the GPT Live bridge (unreachable, busy or unanswered), so the usual phone voice should take over. */
export function bridgeDialFailed(dialCallStatus: string | null | undefined): boolean {
  return ["failed", "busy", "no-answer", "canceled"].includes(dialCallStatus ?? "");
}

// ---- Customer details taken by the receptionist ----

const PLACEHOLDER_NAMES = new Set([
  "unknown",
  "unknown caller",
  "unknown customer",
  "not known",
  "na",
  "n a",
  "none",
  "no name",
  "nil",
  "null",
  "undefined",
  "not provided",
  "not given",
  "not supplied",
  "not stated",
  "not available",
  "unavailable",
  "unspecified",
  "withheld",
  "customer",
  "the customer",
  "customer name",
  "guest",
  "caller",
  "the caller",
  "name",
  "anonymous",
  "anon",
  "someone",
  "person",
  "user",
  "tbc",
  "tba",
]);

/** True when a "name" is a stand-in such as "unknown" or "n/a" rather than something a customer said. */
export function isPlaceholderName(name: string): boolean {
  const text = name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return !/\p{L}/u.test(text) || PLACEHOLDER_NAMES.has(text);
}

// Numbers the phone network sends in place of a hidden caller ID (they spell ANONYMOUS, RESTRICTED, BLOCKED, UNKNOWN, UNAVAILABLE).
const HIDDEN_CALLER_IDS = new Set(["266696687", "7378742883", "2562533", "8656696", "86282452253"]);

/** True for a complete phone number: a full Australian number, or 8 to 15 digits for any other form. */
export function isUsablePhoneNumber(input: string | null | undefined): boolean {
  const text = (input ?? "").trim();
  if (!/^\+?[\d\s().-]+$/.test(text)) return false;
  const digits = text.replace(/\D/g, "");
  if (HIDDEN_CALLER_IDS.has(digits)) return false;
  if (/^\+61/.test(text.replace(/[\s().-]/g, "")) || digits.startsWith("0"))
    return normaliseAuNumber(text) !== null;
  return digits.length >= 8 && digits.length <= 15;
}

export type CustomerDetails =
  | { ok: true; name: string; phone: string; usedCallerNumber: boolean }
  | { ok: false; error: string };

/**
 * Decides the name and number saved with an order, booking or callback the receptionist takes.
 * A stand-in name is refused. A number that is not complete is replaced by the number the customer is ringing from
 * (phone calls only, passed as callerNumber); with neither, the action is refused so the receptionist asks.
 */
export function resolveCustomerDetails(input: {
  name: string;
  phone: string;
  callerNumber: string | null;
  nameRequired?: boolean;
}): CustomerDetails {
  const name = input.name.trim();
  const placeholder = name !== "" && isPlaceholderName(name);
  if ((input.nameRequired ?? true) && (name === "" || placeholder))
    return {
      ok: false,
      error:
        'The customer\'s name is missing. Ask the customer for their name, then try again. Never use a stand-in such as "unknown".',
    };
  const given = input.phone.trim();
  const savedName = placeholder ? "" : name;
  if (isUsablePhoneNumber(given))
    return { ok: true, name: savedName, phone: given, usedCallerNumber: false };
  if (isUsablePhoneNumber(input.callerNumber))
    return { ok: true, name: savedName, phone: input.callerNumber!.trim(), usedCallerNumber: true };
  return {
    ok: false,
    error:
      "The customer's phone number is missing or incomplete. Ask for the full number (for example 0412 345 678), repeat it back, then try again.",
  };
}

/** How a number is said back to a customer: Australian numbers in local form. */
export function spokenPhoneNumber(number: string): string {
  const au = normaliseAuNumber(number);
  return au ? formatAuNumber(au) : number.trim();
}
