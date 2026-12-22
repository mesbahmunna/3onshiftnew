import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { createPublicWidgetBooking } from "@/lib/widget.server";

const bookSchema = z.object({
  slug: z.string().trim().min(1).max(120),
  callId: z.string().uuid().optional(),
  reservationStart: z.string().datetime(),
  partySize: z.number().int().min(1).max(100),
  customerName: z.string().trim().min(1).max(120),
  customerPhone: z.string().trim().min(6).max(30),
  customerEmail: z.string().trim().email("Please enter a valid email address.").max(200),
  customAnswer: z.string().trim().max(1000).optional(),
  seatingAreaId: z.string().uuid().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const Route = createFileRoute("/api/public/widget/book")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = bookSchema.parse(await request.json());
          const reservation = await createPublicWidgetBooking(body);
          return Response.json({ reservation });
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "Could not save booking" },
            { status: 400 },
          );
        }
      },
    },
  },
});
