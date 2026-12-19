import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { runPublicWidgetChat } from "@/lib/widget.server";

const chatSchema = z.object({
  slug: z.string().trim().min(1).max(120),
  callId: z.string().uuid().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(2000),
      }),
    )
    .min(1)
    .max(40),
});

export const Route = createFileRoute("/api/public/widget/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = chatSchema.parse(await request.json());
          const result = await runPublicWidgetChat(body);
          return Response.json(result);
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "Could not send message" },
            { status: 400 },
          );
        }
      },
    },
  },
});
