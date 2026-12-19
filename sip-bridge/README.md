# 3onShift phone bridge

Carries a Twilio phone call into 3onShift's `/api/public/phone/live-relay` so the call is spoken by GPT Live 1.1,
with the same answering model, menu rules and tools as Website Talk.

## Why it exists
GPT Live accepts WebRTC audio only, and the app's hosting cannot run WebRTC or SIP/RTP. This program only
translates audio (`G.711 u-law` <-> WebRTC, no re-encoding) and call signalling. All secrets, the restaurant
choice and the AI instructions stay in the app; the bridge holds no keys.

## What switches a call
A call uses the bridge only when **both** are true:
1. The app has the secrets `PHONE_SIP_BRIDGE_URI` and `PHONE_SIP_BRIDGE_SECRET`.
2. A platform admin set that restaurant's **Call quality** to **GPT Live (test)**.

Every other restaurant stays on the current phone voice. If the bridge cannot be reached, is busy or refuses
the call, the app answers that call with the current phone voice instead.

## Set-up
1. Run this folder on a server with a fixed public IPv4 address (a small VPS is enough):
   ```
   docker build -t phone-bridge .
   docker run -d --restart=always --network host \
     -e SIP_PUBLIC_IP=<server public IPv4> \
     -e APP_LIVE_RELAY_URL=wss://3onshift.com/api/public/phone/live-relay \
     phone-bridge
   ```
2. Open in the server's firewall: UDP 5060 (call signalling) and UDP 20000-20500 (audio), plus all outbound UDP.
   Signalling may be limited to Twilio's SIP addresses; audio must stay open to Twilio's media ranges.
3. Save two secrets in 3onShift:
   - `PHONE_SIP_BRIDGE_URI` = `sip:calls@<server public IPv4>:5060`
   - `PHONE_SIP_BRIDGE_SECRET` = a random value of 32 or more characters
4. Publish, set one test restaurant to **GPT Live (test)** on its admin page, and call its number.
5. To go back, set the restaurant to Premium. No redeploy is needed.

Optional settings: `SIP_PORT` (5060), `RTP_PORT_MIN`/`RTP_PORT_MAX` (20000-20500), `MAX_CALLS` (20).

## Checked so far
- GPT Live accepted a phone-format (PCMU 8 kHz) audio offer.
- A rehearsal with stand-ins for Twilio and GPT Live: call answered, audio in both directions, one heartbeat a
  second, hang-up for a staff hand-over, and a refusal when the app is unreachable.
- Not checked: a real call through Twilio.
