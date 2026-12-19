import { createFileRoute } from "@tanstack/react-router";

// Public address for the direct phone connection; the handler verifies every caller before doing anything.
export const Route = createFileRoute("/api/public/phone/tools")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handlePhoneTools } = await import("@/lib/openai-phone.server");
        return handlePhoneTools(request);
      },
    },
  },
});
