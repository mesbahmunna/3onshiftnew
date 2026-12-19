import { createFileRoute } from "@tanstack/react-router";
import { bridgeDialFailed, isSafeHandoverNumber, normaliseAuNumber, xmlEscape } from "@/lib/phone-rules";
import { shouldRecordCall, startRecordingTwiml } from "@/lib/call-recording-rules";
import { conversationRelayConnect } from "@/lib/phone-twiml";

const xml = (body: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { headers: { "content-type": "text/xml; charset=utf-8" } });

// Runs when the AI part of a phone call ends: hands over to staff when requested, otherwise hangs up.
export const Route = createFileRoute("/api/public/phone/after")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!process.env["TWILIO_AUTH_TOKEN"]) return new Response("Phone calls are not set up", { status: 503 });
        const { readVerifiedWebhook } = await import("@/lib/phone-relay.server");
        const params = await readVerifiedWebhook(request);
        if (!params) return new Response("Signature rejected", { status: 403 });

        let action = "";
        try { action = String((JSON.parse(params["HandoffData"] ?? "{}") as { action?: unknown }).action ?? ""); } catch { action = ""; }
        const dialStatus = params["DialCallStatus"] ?? "";
        const dialFailed = bridgeDialFailed(dialStatus);
        const sessionFailed = params["SessionStatus"] === "failed";

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: call } = await supabaseAdmin.from("calls").select("id, restaurant_id, outcome").eq("provider_call_id", params["CallSid"] ?? "").maybeSingle();
        if (!call) return xml("<Hangup/>");
        // The GPT Live bridge could not take the call: the caller is still on the line, so the usual phone voice answers instead.
        if (dialFailed && call.outcome === "in_progress") {
          const { data: fallback } = await supabaseAdmin.from("restaurants").select("name, greeting, voice, call_quality, call_recording_enabled").eq("id", call.restaurant_id).maybeSingle();
          if (fallback) {
            console.error("GPT Live phone bridge did not answer; using the usual phone voice", dialStatus);
            const host = new URL(request.url).host;
            // The caller already heard the recording notice before the failed connection; it is not repeated.
            return xml(`${shouldRecordCall(fallback) ? startRecordingTwiml(host) : ""}${conversationRelayConnect(host, fallback)}`);
          }
        }
        // A call spoken by GPT Live ends here with no relay to close its record, so a normal ending is saved now.
        if (dialStatus === "completed")
          await supabaseAdmin.from("calls").update({ outcome: "completed", ended_at: new Date().toISOString(), usage_seconds: Number(params["DialCallDuration"]) || null }).eq("id", call.id).eq("outcome", "in_progress");
        const shouldTransfer =
          action === "transfer" ||
          action === "fallback" ||
          sessionFailed ||
          dialFailed ||
          call.outcome === "transferred";
        if (!shouldTransfer) return xml("<Hangup/>");
        const [{ data: restaurant }, { data: setup }] = await Promise.all([
          supabaseAdmin.from("restaurants").select("transfer_phone, phone_number, call_recording_enabled").eq("id", call.restaurant_id).single(),
          supabaseAdmin.from("phone_setups").select("existing_number").eq("restaurant_id", call.restaurant_id).maybeSingle(),
        ]);
        const staffNumber = restaurant && isSafeHandoverNumber(restaurant.transfer_phone, restaurant.phone_number, setup?.existing_number || null) ? normaliseAuNumber(restaurant.transfer_phone) : null;
        if (sessionFailed || dialFailed) await supabaseAdmin.from("calls").update({ outcome: staffNumber ? "transferred" : "failed", error_message: "The phone voice service ended unexpectedly", ended_at: new Date().toISOString() }).eq("id", call.id).eq("outcome", "in_progress");
        // Only the AI part of a call is recorded: recording stops before staff pick up. A failure here never blocks the handover.
        if (staffNumber && shouldRecordCall(restaurant)) {
          const { stopCallRecording } = await import("@/lib/twilio.server");
          await stopCallRecording(params["CallSid"] ?? "");
        }
        const sorry = `<Say language="en-AU">Sorry, nobody is available right now. Please call back shortly.</Say><Hangup/>`;
        return xml(staffNumber ? `<Dial answerOnBridge="true" timeout="25">${xmlEscape(staffNumber)}</Dial>${sorry}` : sorry);
      },
    },
  },
});
