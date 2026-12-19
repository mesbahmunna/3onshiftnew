import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/ghl/availability")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateGhlRequest } = await import("@/lib/ghl-auth.server");
        const auth = await authenticateGhlRequest(request);
        if (!auth.ok) return auth.response;

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
        }

        try {
          const { runGhlAvailabilityCheck } = await import("@/lib/ghl.server");
          return Response.json(await runGhlAvailabilityCheck(auth.context.restaurant, body));
        } catch (error) {
          return Response.json(
            {
              ok: false,
              error: error instanceof Error ? error.message : "Could not check availability",
            },
            { status: 400 },
          );
        }
      },
    },
  },
});
