import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

async function handleCleanup(request: Request): Promise<Response> {
  const unauthorized = await authenticateCronRequest(request);
  if (unauthorized) return unauthorized;

  const { deleteExpiredRecordings, retryUnsavedRecordings } = await import(
    "@/lib/call-recordings.server"
  );
  const expired = await deleteExpiredRecordings(new Date().toISOString());
  const retried = await retryUnsavedRecordings();
  return Response.json({
    ok: true,
    deleted: expired.deleted,
    saved: retried.saved,
    stillFailing: retried.stillFailing,
  });
}

export const Route = createFileRoute("/api/cron/call-recording-cleanup")({
  server: {
    handlers: {
      GET: ({ request }) => handleCleanup(request),
      POST: ({ request }) => handleCleanup(request),
    },
  },
});
