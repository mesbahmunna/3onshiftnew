/**
 * Phone bridge: carries a Twilio <Dial><Sip> call into 3onShift's /api/public/phone/live-relay so the call
 * is spoken by GPT Live 1.1.
 *
 * It only translates audio (phone G.711 u-law <-> WebRTC) and call signalling. Every secret, the restaurant
 * choice and the AI instructions stay inside the 3onShift app; this program is trusted with nothing but the
 * short-lived signed token Twilio passes on each call, which the app verifies.
 */
import dgram from "node:dgram";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { MediaStreamTrack, RTCPeerConnection, RTCRtpCodecParameters } from "werift";
import WebSocket from "ws";

type SipUri = { name?: string; uri: string; params: Record<string, string> };
type SipMessage = {
  method?: string;
  uri?: string;
  status?: number;
  headers: Record<string, unknown> & { to: SipUri; from: SipUri };
  content?: string;
};
const sip = createRequire(import.meta.url)("sip") as {
  start(options: Record<string, unknown>, onRequest: (rq: SipMessage) => void): void;
  send(msg: Record<string, unknown>): void;
  makeResponse(rq: SipMessage, status: number, reason: string): SipMessage;
};

const APP_WS_BASE = (
  process.env["APP_LIVE_RELAY_URL"] ?? "wss://3onshift.com/api/public/phone/live-relay"
).replace(/\/+$/, "");
const PUBLIC_HOST = process.env["SIP_PUBLIC_IP"] ?? "0.0.0.0";
const SIP_PORT = Number(process.env["SIP_PORT"] ?? "5060");
const RTP_PORT_MIN = Number(process.env["RTP_PORT_MIN"] ?? "20000");
const RTP_PORT_MAX = Number(process.env["RTP_PORT_MAX"] ?? "20500");
const MAX_CALLS = Number(process.env["MAX_CALLS"] ?? "20");
/** GPT Live ends a session that has no heartbeat for five seconds once media is up. */
const HEARTBEAT_MS = 1000;
/** Media must connect within GPT Live's 12-second startup grace. */
const CONNECT_TIMEOUT_MS = 11_000;

let nextRtpPort = RTP_PORT_MIN;
function allocRtpPort(): number {
  const port = nextRtpPort;
  nextRtpPort = port + 2 > RTP_PORT_MAX ? RTP_PORT_MIN : port + 2;
  return port;
}

function extractBridgeToken(rq: SipMessage): string | null {
  const headerVal = rq.headers["x-3onshift-token"];
  if (typeof headerVal === "string" && headerVal.trim()) return headerVal.trim();
  const match = /[?&]X-3onShift-Token=([^&;\s>]+)/i.exec(rq.uri ?? "");
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function parseRemoteRtp(sdp: string): { ip: string; port: number } | null {
  const ipMatch = /^c=IN IP4 ([^\r\n]+)/m.exec(sdp);
  const audio = /^m=audio (\d+) RTP\/AVP ([\d ]+)/m.exec(sdp);
  if (!ipMatch?.[1] || !audio?.[1] || !audio[2]) return null;
  // The phone side must offer G.711 u-law (payload type 0), the only format passed through.
  if (!audio[2].trim().split(/\s+/).includes("0")) return null;
  return { ip: ipMatch[1].trim(), port: Number(audio[1]) };
}

type ActiveCall = { end: (reason: string) => void };
const activeCalls = new Map<string, ActiveCall>();

async function handleInvite(rq: SipMessage) {
  const callId = String(rq.headers["call-id"] ?? "");
  if (activeCalls.has(callId)) return; // a repeated INVITE for a call already being set up
  const token = extractBridgeToken(rq);
  if (!token || !rq.content) return void sip.send(sip.makeResponse(rq, 403, "Missing bridge token"));
  if (activeCalls.size >= MAX_CALLS) return void sip.send(sip.makeResponse(rq, 486, "Busy Here"));
  const offered = parseRemoteRtp(rq.content);
  if (!offered) return void sip.send(sip.makeResponse(rq, 488, "Not Acceptable Here"));
  sip.send(sip.makeResponse(rq, 100, "Trying"));

  const localTag = randomBytes(6).toString("hex");
  let rtpTarget = offered;
  let answered = false;
  let ended = false;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let readyPoll: ReturnType<typeof setInterval> | undefined;
  let connectTimer: ReturnType<typeof setTimeout> | undefined;
  let ws: WebSocket | undefined;

  const rtpSocket = dgram.createSocket("udp4");
  const rtpPort = allocRtpPort();
  const pc = new RTCPeerConnection({
    codecs: {
      audio: [
        new RTCRtpCodecParameters({
          mimeType: "audio/PCMU",
          clockRate: 8000,
          channels: 1,
          payloadType: 0,
        }),
      ],
    },
  });

  const sendBye = () => {
    const contact = (rq.headers["contact"] as SipUri[] | undefined)?.[0]?.uri;
    if (!contact) return;
    const route = rq.headers["record-route"];
    sip.send({
      method: "BYE",
      uri: contact,
      headers: {
        to: rq.headers.from,
        from: { ...rq.headers.to, params: { ...rq.headers.to.params, tag: localTag } },
        "call-id": callId,
        cseq: { method: "BYE", seq: 1 },
        via: [],
        ...(route ? { route } : {}),
      },
    });
  };

  /** Ends the call once: before it is answered the phone side gets a refusal (the app then falls back), afterwards a hang-up. */
  const end = (reason: string, byPhoneSide = false) => {
    if (ended) return;
    ended = true;
    clearInterval(heartbeat);
    clearInterval(readyPoll);
    clearTimeout(connectTimer);
    activeCalls.delete(callId);
    console.log(`call ${callId} ended: ${reason}`);
    try {
      if (!byPhoneSide) {
        if (answered) sendBye();
        else sip.send(sip.makeResponse(rq, 503, "Service Unavailable"));
      }
    } catch {
      // the phone side has already gone
    }
    try {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "session.close" }));
      ws?.close();
    } catch {
      // ignore
    }
    void pc.close().catch(() => undefined);
    try {
      rtpSocket.close();
    } catch {
      // ignore
    }
  };
  activeCalls.set(callId, { end: (reason) => end(reason, true) });

  try {
    await new Promise<void>((resolve, reject) => {
      rtpSocket.once("error", reject);
      rtpSocket.bind(rtpPort, () => resolve());
    });
    rtpSocket.on("error", () => end("phone audio socket failed"));
  } catch {
    return end("no free audio port");
  }

  const localTrack = new MediaStreamTrack({ kind: "audio" });
  pc.addTransceiver(localTrack, { direction: "sendrecv" });
  // GPT Live expects this channel to exist in the offer; all commands travel over the app socket instead.
  const events = pc.createDataChannel("oai-events");

  // Caller audio -> GPT Live. Only speech packets (payload type 0) pass; keypad tones and other types are dropped.
  rtpSocket.on("message", (pkt, from) => {
    if (pkt.length < 12 || (pkt[1]! & 0x7f) !== 0) return;
    rtpTarget = { ip: from.address, port: from.port }; // reply to where the audio really comes from
    if (answered) localTrack.writeRtp(pkt);
  });
  // GPT Live audio -> caller.
  pc.onTrack.subscribe((track) => {
    track.onReceiveRtp.subscribe((rtp) => {
      if (ended) return;
      rtp.header.payloadType = 0;
      rtpSocket.send(rtp.serialize(), rtpTarget.port, rtpTarget.ip);
    });
  });

  const answerPhone = () => {
    const ok = sip.makeResponse(rq, 200, "OK");
    ok.headers.to = { ...rq.headers.to, params: { ...rq.headers.to.params, tag: localTag } };
    if (rq.headers["record-route"]) ok.headers["record-route"] = rq.headers["record-route"];
    ok.headers["contact"] = [{ uri: `sip:bridge@${PUBLIC_HOST}:${SIP_PORT}` }];
    ok.headers["content-type"] = "application/sdp";
    ok.content = [
      "v=0",
      `o=- ${Date.now()} 1 IN IP4 ${PUBLIC_HOST}`,
      "s=3onShift",
      `c=IN IP4 ${PUBLIC_HOST}`,
      "t=0 0",
      `m=audio ${rtpPort} RTP/AVP 0`,
      "a=rtpmap:0 PCMU/8000",
      "a=ptime:20",
      "a=sendrecv",
      "",
    ].join("\r\n");
    sip.send(ok as unknown as Record<string, unknown>);
    answered = true;
  };

  await pc.setLocalDescription(await pc.createOffer());
  await new Promise<void>((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    const timer = setTimeout(resolve, 3000);
    pc.iceGatheringStateChange.subscribe((state) => {
      if (state !== "complete") return;
      clearTimeout(timer);
      resolve();
    });
  });
  if (ended) return;

  const socket = new WebSocket(`${APP_WS_BASE}?token=${encodeURIComponent(token)}`);
  ws = socket;
  socket.on("open", () => {
    socket.send(JSON.stringify({ type: "app.start", sdp: pc.localDescription?.sdp }));
  });
  socket.on("message", (raw) => {
    void (async () => {
      const event = JSON.parse(raw.toString()) as { type?: string; transport?: { sdp?: string } };
      if (event.type === "gateway.session.created" && event.transport?.sdp) {
        await pc.setRemoteDescription({ type: "answer", sdp: event.transport.sdp });
        connectTimer = setTimeout(() => end("audio did not connect to GPT Live"), CONNECT_TIMEOUT_MS);
        // Answer the phone and start heartbeats only once audio really flows, as the browser client does.
        readyPoll = setInterval(() => {
          if (pc.connectionState !== "connected" || events.readyState !== "open") return;
          clearInterval(readyPoll);
          clearTimeout(connectTimer);
          answerPhone();
          const beat = () => {
            if (socket.readyState === WebSocket.OPEN)
              socket.send(JSON.stringify({ type: "gateway.heartbeat" }));
          };
          beat();
          heartbeat = setInterval(beat, HEARTBEAT_MS);
          socket.send(JSON.stringify({ type: "app.ready" }));
        }, 100);
      } else if (event.type === "app.transfer") {
        // Let the hand-over sentence finish and the app record the transfer, then hang up so Twilio dials staff.
        setTimeout(() => {
          if (ended) return;
          if (socket.readyState === WebSocket.OPEN)
            socket.send(JSON.stringify({ type: "session.close" }));
          setTimeout(() => end("handed to staff"), 2500);
        }, 4000);
      } else if (event.type === "app.error" || event.type === "gateway.session.closing") {
        end(event.type);
      }
    })().catch(() => end("bad message from the app"));
  });
  socket.on("close", () => end("app connection closed"));
  socket.on("error", () => end("app connection refused"));
  pc.connectionStateChange.subscribe((state) => {
    if (state === "failed" || state === "closed") end(`audio connection ${state}`);
  });
}

sip.start({ port: SIP_PORT, address: "0.0.0.0", publicAddress: PUBLIC_HOST }, (rq: SipMessage) => {
  const callId = String(rq.headers["call-id"] ?? "");
  if (rq.method === "INVITE") {
    void handleInvite(rq).catch((error) => {
      console.error("call setup failed", error);
      const call = activeCalls.get(callId);
      if (call) activeCalls.delete(callId);
      sip.send(sip.makeResponse(rq, 500, "Bridge Error"));
    });
  } else if (rq.method === "ACK") {
    // An ACK is never answered.
  } else if (rq.method === "BYE" || rq.method === "CANCEL") {
    activeCalls.get(callId)?.end(rq.method === "BYE" ? "caller hung up" : "caller gave up");
    sip.send(sip.makeResponse(rq, 200, "OK"));
  } else if (rq.method === "OPTIONS") {
    sip.send(sip.makeResponse(rq, 200, "OK"));
  } else {
    sip.send(sip.makeResponse(rq, 405, "Method Not Allowed"));
  }
});

console.log(`3onShift phone bridge listening on ${PUBLIC_HOST}:${SIP_PORT}`);
