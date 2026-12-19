import { createFileRoute } from "@tanstack/react-router";
import { type StripeEnv, type VerifiedStripeEvent, verifyWebhook } from "@/lib/stripe.server";

// Public by design (Stripe sends no session): every request must pass signature verification
// for its environment before anything is read or written.
export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawEnv = new URL(request.url).searchParams.get("env");
        if (rawEnv !== "sandbox" && rawEnv !== "live") {
          console.error("Payments webhook: invalid or missing env");
          return Response.json({ received: true, ignored: "invalid env" });
        }
        const env: StripeEnv = rawEnv;

        let event: VerifiedStripeEvent;
        try {
          event = await verifyWebhook(request, env);
        } catch (error) {
          console.error("Payments webhook rejected:", error instanceof Error ? error.message : "unknown");
          return new Response("Invalid webhook", { status: 400 });
        }

        try {
          // Preserve verified Stripe signature checks and guest order payment/refund handling.
          // Software subscription updates are retired so Stripe events never alter assigned packages or fire billing alerts.
          const { handleOrderPaymentEvent } = await import("@/lib/order-payments.server");
          if (await handleOrderPaymentEvent(event, env)) return Response.json({ received: true });
          return Response.json({ received: true, softwareBillingRetired: true });
        } catch (error) {
          const detail = error instanceof Error ? error.message : "unknown";
          console.error("Order payment webhook failed:", event.type, event.id, detail);
          return new Response("Webhook processing failed", { status: 500 });
        }
      },
    },
  },
});
