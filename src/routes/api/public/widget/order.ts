import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { createPublicWidgetOrder } from "@/lib/widget.server";

const orderSchema = z.object({
  slug: z.string().trim().min(1).max(120),
  callId: z.string().uuid().optional(),
  orderType: z.enum(["pickup", "delivery"]),
  customerName: z.string().trim().min(1).max(120),
  customerPhone: z.string().trim().min(6).max(30),
  deliveryAddress: z.string().trim().max(300).optional(),
  deliverySuburb: z.string().trim().max(120).optional(),
  deliveryPostcode: z.string().trim().max(10).optional(),
  requestedAtLocal: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        menu_item_id: z.string().uuid(),
        quantity: z.number().int().min(1).max(50),
        option_ids: z.array(z.string().uuid()).optional(),
        notes: z.string().max(300).optional(),
      }),
    )
    .min(1)
    .max(50),
});

export const Route = createFileRoute("/api/public/widget/order")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = orderSchema.parse(await request.json());
          const order = await createPublicWidgetOrder(body);
          return Response.json({ order });
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "Could not place order" },
            { status: 400 },
          );
        }
      },
    },
  },
});
