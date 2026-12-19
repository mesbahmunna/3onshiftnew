import { createFileRoute } from "@tanstack/react-router";
import { isRecordingSid } from "@/lib/call-recording-rules";

// Receives the phone provider's notice that a call recording has finished. Only signed provider requests are accepted.
export const Route = createFileRoute("/api/public/phone/recording")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!process.env["TWILIO_AUTH_TOKEN"]) return new Response("Phone calls are not set up", { status: 503 });
        const { readVerifiedWebhook } = await import("@/lib/phone-relay.server");
        const params = await readVerifiedWebhook(request);
        if (!params) return new Response("Signature rejected", { status: 403 });
        const callSid = params["CallSid"] ?? "";
        const recordingSid = params["RecordingSid"] ?? "";
        if (!/^CA[0-9a-f]{32}$/i.test(callSid)) return new Response("Invalid call", { status: 400 });
        const status = params["RecordingStatus"] ?? "";
        if (status === "absent") {
          console.error("A call that should have been recorded produced no recording");
          return new Response(null, { status: 204 });
        }
        if (status !== "completed") return new Response(null, { status: 204 });
        if (!isRecordingSid(recordingSid)) return new Response("Invalid recording", { status: 400 });
        const duration = Number(params["RecordingDuration"]);
        const { saveFinishedRecording } = await import("@/lib/call-recordings.server");
        // A failed save is retried by the daily clean-up, so the provider is always told the notice arrived.
        await saveFinishedRecording({ callSid, recordingSid, durationSeconds: Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : null });
        return new Response(null, { status: 204 });
      },
    },
  },
});
