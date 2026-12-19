import { createFileRoute } from "@tanstack/react-router";

async function handleContext(request: Request) {
  const { authenticateGhlRequest } = await import("@/lib/ghl-auth.server");
  const auth = await authenticateGhlRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const { getGhlContextPayload } = await import("@/lib/ghl.server");
    return Response.json(await getGhlContextPayload(auth.context.restaurant));
  } catch (error) {
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : "Could not load context" },
      { status: 500 },
    );
  }
}

export const Route = createFileRoute("/api/public/ghl/context")({
  server: {
    handlers: {
      GET: ({ request }) => handleContext(request),
      POST: ({ request }) => handleContext(request),
    },
  },
});
