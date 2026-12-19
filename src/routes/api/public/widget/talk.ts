import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { createPublicWidgetTalkSession } from "@/lib/widget.server";

const talkSchema = z.object({
  slug: z.string().trim().min(1).max(120),
});

export const Route = createFileRoute("/api/public/widget/talk")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = talkSchema.parse(await request.json());
          const session = await createPublicWidgetTalkSession(body.slug);
          return Response.json(session);
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "Could not start web call" },
            { status: 400 },
          );
        }
      },
    },
  },
});
