// Direct Twilio REST integration. Voice uses AU1; SMS uses separate US1 credentials without falling back to voice.
const DEFAULT_VOICE_API_ORIGIN = "https://api.au1.twilio.com";
const DEFAULT_SMS_API_ORIGIN = "https://api.twilio.com";

function voiceCredentials(): { accountSid: string; authHeader: string } | null {
  const accountSid = process.env["TWILIO_ACCOUNT_SID"]?.trim();
  if (!accountSid) return null;
  const apiKey = process.env["TWILIO_API_KEY"]?.trim();
  const apiSecret = process.env["TWILIO_API_SECRET"]?.trim();
  if (apiKey && apiSecret) {
    return {
      accountSid,
      authHeader: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`,
    };
  }
  const authToken = process.env["TWILIO_AUTH_TOKEN"]?.trim();
  if (authToken) {
    return {
      accountSid,
      authHeader: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
    };
  }
  return null;
}

function smsCredentials(): { accountSid: string; authHeader: string } | null {
  const accountSid =
    process.env["TWILIO_SMS_ACCOUNT_SID"]?.trim() || process.env["TWILIO_ACCOUNT_SID"]?.trim();
  if (!accountSid) return null;
  const apiKey = process.env["TWILIO_API_KEY_1"]?.trim();
  const apiSecret = process.env["TWILIO_API_SECRET_1"]?.trim();
  if (apiKey && apiSecret) {
    return {
      accountSid,
      authHeader: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`,
    };
  }
  const smsToken = process.env["TWILIO_SMS_AUTH_TOKEN"]?.trim();
  if (smsToken) {
    return {
      accountSid,
      authHeader: `Basic ${Buffer.from(`${accountSid}:${smsToken}`).toString("base64")}`,
    };
  }
  return null;
}

export function phoneProviderReady(): { connected: boolean; signing: boolean } {
  return {
    connected: Boolean(voiceCredentials()),
    signing: Boolean(process.env["TWILIO_AUTH_TOKEN"]?.trim()),
  };
}

export class PhoneProviderError extends Error {
  constructor(readonly status: number, readonly body: string) {
    super(`Phone provider request failed [${status}]: ${body}`);
  }
}

export async function twilioRequest<T>(
  method: "GET" | "POST",
  path: string,
  params: Record<string, string> = {},
): Promise<T> {
  return requestWithChannel<T>(method, path, params, "voice");
}

function channelConfig(channel: "voice" | "sms") {
  if (channel === "sms") {
    const creds = smsCredentials();
    if (!creds) throw new Error("The phone provider SMS connection is not connected yet");
    const origin = (process.env["TWILIO_SMS_API_ORIGIN"]?.trim() || DEFAULT_SMS_API_ORIGIN).replace(/\/+$/, "");
    return { ...creds, baseUrl: `${origin}/2010-04-01/Accounts/${encodeURIComponent(creds.accountSid)}` };
  }
  const creds = voiceCredentials();
  if (!creds) throw new Error("The phone provider is not connected yet");
  const origin = (process.env["TWILIO_VOICE_API_ORIGIN"]?.trim() || DEFAULT_VOICE_API_ORIGIN).replace(/\/+$/, "");
  return { ...creds, baseUrl: `${origin}/2010-04-01/Accounts/${encodeURIComponent(creds.accountSid)}` };
}

async function requestWithChannel<T>(
  method: "GET" | "POST",
  path: string,
  params: Record<string, string>,
  channel: "voice" | "sms",
): Promise<T> {
  const cfg = channelConfig(channel);
  const query = new URLSearchParams(params);
  const url = `${cfg.baseUrl}${path}${method === "GET" && query.size ? `?${query}` : ""}`;
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: cfg.authHeader,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(method === "POST" ? { body: query } : {}),
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`Phone provider request failed [${response.status}]: ${body}`);
    throw new PhoneProviderError(response.status, body);
  }
  return (await response.json()) as T;
}

export type AvailableNumber = { phone_number: string; friendly_name: string; locality: string | null; region: string | null };
export async function searchAvailableNumbers(locality: string): Promise<AvailableNumber[]> {
  const base = { VoiceEnabled: "true", PageSize: "3" };
  const local = locality
    ? await twilioRequest<{ available_phone_numbers: AvailableNumber[] }>("GET", "/AvailablePhoneNumbers/AU/Local.json", { ...base, InLocality: locality })
    : { available_phone_numbers: [] };
  if (local.available_phone_numbers.length) return local.available_phone_numbers.slice(0, 3);
  const any = await twilioRequest<{ available_phone_numbers: AvailableNumber[] }>("GET", "/AvailablePhoneNumbers/AU/Local.json", base);
  return any.available_phone_numbers.slice(0, 3);
}

export type OwnedNumber = { sid: string; phone_number: string; friendly_name: string; status?: string | null; capabilities?: { voice?: boolean }; voice_url?: string | null };
export async function listOwnedNumbers(): Promise<OwnedNumber[]> {
  const numbers: OwnedNumber[] = [];
  let params: Record<string, string> = { PageSize: "100" };
  for (let page = 0; page < 20; page++) {
    const result = await twilioRequest<{ incoming_phone_numbers: OwnedNumber[]; next_page_uri: string | null }>("GET", "/IncomingPhoneNumbers.json", params);
    numbers.push(...result.incoming_phone_numbers);
    if (!result.next_page_uri) return numbers;
    params = Object.fromEntries(new URL(result.next_page_uri, DEFAULT_SMS_API_ORIGIN).searchParams);
  }
  throw new Error("There are too many phone numbers to load at once. Contact 3onShift.");
}

export async function findOwnedNumber(phoneNumber: string): Promise<OwnedNumber | null> {
  const result = await twilioRequest<{ incoming_phone_numbers: OwnedNumber[] }>("GET", "/IncomingPhoneNumbers.json", { PhoneNumber: phoneNumber });
  return result.incoming_phone_numbers[0] ?? null;
}

export async function purchaseNumber(input: { phoneNumber: string; friendlyName: string; voiceUrl: string; bundleSid: string; addressSid: string }): Promise<OwnedNumber> {
  return twilioRequest<OwnedNumber>("POST", "/IncomingPhoneNumbers.json", {
    PhoneNumber: input.phoneNumber,
    FriendlyName: input.friendlyName,
    VoiceUrl: input.voiceUrl,
    VoiceMethod: "POST",
    BundleSid: input.bundleSid,
    AddressSid: input.addressSid,
  });
}

export async function setNumberVoiceUrl(sid: string, voiceUrl: string): Promise<OwnedNumber> {
  return twilioRequest<OwnedNumber>("POST", `/IncomingPhoneNumbers/${sid}.json`, { VoiceUrl: voiceUrl, VoiceMethod: "POST" });
}

/** Sends one text from a number 3onShift owns. Returns the provider's message id. */
export async function sendSms(input: { from: string; to: string; body: string }): Promise<{ sid: string; status: string }> {
  return requestWithChannel<{ sid: string; status: string }>("POST", "/Messages.json", { From: input.from, To: input.to, Body: input.body }, "sms");
}

/** Stops the recording running on a call, if any. Never throws: a handover must go ahead either way. */
export async function stopCallRecording(callSid: string): Promise<void> {
  if (!/^CA[0-9a-f]{32}$/i.test(callSid)) return;
  try {
    const cfg = channelConfig("voice");
    const response = await fetch(`${cfg.baseUrl}/Calls/${callSid}/Recordings/Twilio.json`, {
      method: "POST",
      headers: { Authorization: cfg.authHeader, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ Status: "stopped" }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok && response.status !== 404) console.error(`Could not stop the call recording [${response.status}]`);
  } catch (error) {
    console.error("Could not stop the call recording", error instanceof Error ? error.message : error);
  }
}

/** Downloads one finished recording as MP3 from the provider. */
export async function fetchRecordingAudio(recordingSid: string, maxBytes: number): Promise<ArrayBuffer> {
  const cfg = channelConfig("voice");
  const response = await fetch(`${cfg.baseUrl}/Recordings/${recordingSid}.mp3`, {
    headers: { Authorization: cfg.authHeader },
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`Recording download failed [${response.status}]: ${body.slice(0, 300)}`);
    throw new PhoneProviderError(response.status, body.slice(0, 300));
  }
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes) throw new Error("The recording is too large to keep");
  const audio = await response.arrayBuffer();
  if (!audio.byteLength) throw new Error("The recording is empty");
  if (audio.byteLength > maxBytes) throw new Error("The recording is too large to keep");
  return audio;
}

/** Removes the provider's copy once ours is saved, so storage is paid for once. Returns whether it is gone. */
export async function deleteProviderRecording(recordingSid: string): Promise<boolean> {
  try {
    const cfg = channelConfig("voice");
    const response = await fetch(`${cfg.baseUrl}/Recordings/${recordingSid}.json`, {
      method: "DELETE",
      headers: { Authorization: cfg.authHeader },
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok || response.status === 404) return true;
    console.error(`Could not delete the provider's recording copy [${response.status}]: ${(await response.text()).slice(0, 300)}`);
  } catch (error) {
    console.error("Could not delete the provider's recording copy", error instanceof Error ? error.message : error);
  }
  return false;
}
