import { createFileRoute } from "@tanstack/react-router";
import {
  PHONE_AFTER_PATH,
  isSafeHandoverNumber,
  normaliseAuNumber,
  xmlEscape,
} from "@/lib/phone-rules";
import { usesLivePhoneSpeech } from "@/lib/call-quality";
import { dialRecordingAttributes, shouldRecordCall, startRecordingTwiml } from "@/lib/call-recording-rules";
import { conversationRelayConnect, recordingNoticeSay } from "@/lib/phone-twiml";

const xml = (body: string, status = 200) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, {
    status,
    headers: { "content-type": "text/xml; charset=utf-8" },
  });
const say = (text: string) => `<Say language="en-AU">${xmlEscape(text)}</Say>`;

// Answers a real phone call: only verified provider requests for a number assigned to one restaurant are accepted.
export const Route = createFileRoute("/api/public/phone/voice")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!process.env["TWILIO_AUTH_TOKEN"])
          return new Response("Phone calls are not set up", { status: 503 });
        const { readVerifiedWebhook } = await import("@/lib/phone-relay.server");
        const params = await readVerifiedWebhook(request);
        if (!params) return new Response("Signature rejected", { status: 403 });
        const callSid = params["CallSid"] ?? "";
        const to = params["To"] ?? "";
        if (!/^CA[0-9a-f]{32}$/i.test(callSid) || !/^\+\d{6,15}$/.test(to))
          return new Response("Invalid call", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // The dialled AI number alone decides the restaurant; caller and forwarded-from numbers never do.
        const { data: restaurant } = await supabaseAdmin
          .from("restaurants")
          .select("id, name, greeting, ai_paused, transfer_phone, phone_number, voice, call_quality, call_recording_enabled")
          .eq("phone_number", to)
          .maybeSingle();
        if (!restaurant) return xml(`${say("Sorry, this number is not in service.")}<Hangup/>`);

        const { data: setup } = await supabaseAdmin
          .from("phone_setups")
          .select("existing_number")
          .eq("restaurant_id", restaurant.id)
          .maybeSingle();
        const staffNumber = isSafeHandoverNumber(
          restaurant.transfer_phone,
          restaurant.phone_number,
          setup?.existing_number || null,
        )
          ? normaliseAuNumber(restaurant.transfer_phone)
          : null;
        const from = /^\+\d{6,15}$/.test(params["From"] ?? "") ? params["From"]! : null;

        // A plan that has ended is handled like a paused receptionist: staff still get the call.
        const { checkServiceAccess } = await import("@/lib/subscriptions.server");
        const phoneAccess = await checkServiceAccess(restaurant.id, "phone_orders");
        if (restaurant.ai_paused || !phoneAccess.allowed) {
          await supabaseAdmin.from("calls").upsert(
            {
              restaurant_id: restaurant.id,
              direction: "inbound",
              access_source: "phone",
              provider_call_id: callSid,
              customer_phone: from,
              outcome: staffNumber ? "transferred" : "missed",
              summary: restaurant.ai_paused
                ? "The AI receptionist was paused."
                : "The AI receptionist is not included in the restaurant's current plan.",
              ended_at: new Date().toISOString(),
            },
            { onConflict: "provider_call_id", ignoreDuplicates: true },
          );
          return xml(
            staffNumber
              ? `<Dial answerOnBridge="true" timeout="25">${xmlEscape(staffNumber)}</Dial>`
              : `${say(`Thanks for calling ${restaurant.name}. We can't take your call right now. Please try again later.`)}<Hangup/>`,
          );
        }

        // Provider retries of the same call must not create a second record.
        const { data: callRow, error } = await supabaseAdmin
          .from("calls")
          .upsert(
            {
              restaurant_id: restaurant.id,
              direction: "inbound",
              access_source: "phone",
              provider_call_id: callSid,
              customer_phone: from,
              outcome: "in_progress",
            },
            { onConflict: "provider_call_id", ignoreDuplicates: true },
          )
          .select("id")
          .maybeSingle();
        if (error) {
          console.error("Could not record phone call", error.message);
          return xml(
            `${say("Sorry, we can't take your call right now. Please try again shortly.")}<Hangup/>`,
          );
        }
        const host = new URL(request.url).host;
        const origin = `https://${host}`;
        // Only calls the AI answers are recorded, and only while the restaurant's switch is on.
        const record = shouldRecordCall(restaurant);

        // Route via Twilio SIP -> SIP-to-WebRTC bridge -> GPT Live 1.1 when configured.
        const { isSipPhoneModeReady, signPhoneBridgeToken, buildSipDialUri } = await import(
          "@/lib/phone-sip.server"
        );
        // Only a restaurant an admin set to "GPT Live (test)" uses the bridge; everyone else stays on the current voice.
        const { isOpenAiPhoneReady, openAiSipUri, phoneCallTokenSecret, PHONE_CALL_TOKEN_TTL_MS } = await import("@/lib/openai-phone");
        // The direct connection is used when its account is set up; otherwise the separate bridge, when that is.
        const direct = isOpenAiPhoneReady(process.env);
        if (usesLivePhoneSpeech(restaurant.call_quality, direct || isSipPhoneModeReady())) {
          const resolvedCallId =
            callRow?.id ??
            (
              await supabaseAdmin
                .from("calls")
                .select("id")
                .eq("provider_call_id", callSid)
                .maybeSingle()
            ).data?.id;
          if (resolvedCallId) {
            const pass = { callId: resolvedCallId, restaurantId: restaurant.id, callSid };
            const bridgeToken = direct
              ? await signPhoneBridgeToken(pass, PHONE_CALL_TOKEN_TTL_MS, phoneCallTokenSecret(process.env))
              : await signPhoneBridgeToken(pass);
            const sipUri = buildSipDialUri(
              direct ? openAiSipUri(process.env["OPENAI_PROJECT_ID"]!) : process.env["PHONE_SIP_BRIDGE_URI"]!,
              bridgeToken,
            );
            return xml(
              `${record ? recordingNoticeSay(restaurant) : ""}<Dial action="${xmlEscape(`${origin}${PHONE_AFTER_PATH}`)}" timeout="25"${record ? dialRecordingAttributes(host) : ""}><Sip>${xmlEscape(sipUri)}</Sip></Dial>`,
            );
          }
        }

        return xml(`${record ? startRecordingTwiml(host) : ""}${conversationRelayConnect(host, restaurant, { recordingNotice: record })}`);
      },
    },
  },
});
