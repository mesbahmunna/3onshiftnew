import { createFileRoute } from "@tanstack/react-router";

// Public by design (the database calls it with no session): the caller must carry the saved pass
// before anything is read, and the request only names an alert that was already saved.
export const Route = createFileRoute("/api/public/notifications/email")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { deliverTeamEmail, isTeamEmailHookCaller, teamEmailPayload } = await import("@/lib/team-email.server");
        if (!(await isTeamEmailHookCaller(request.headers.get("x-hook-token")))) {
          return new Response("Not allowed", { status: 401 });
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return new Response("Invalid request", { status: 400 });
        }
        const parsed = teamEmailPayload.safeParse(body);
        if (!parsed.success) return new Response("Invalid request", { status: 400 });
        const outcome = await deliverTeamEmail(parsed.data);
        return Response.json({ received: true, ...outcome });
      },
    },
  },
});
