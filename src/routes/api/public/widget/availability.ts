import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getPublicWidgetAvailability } from "@/lib/widget.server";

export const Route = createFileRoute("/api/public/widget/availability")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const slug = url.searchParams.get("slug")?.trim() ?? "";
          const date = url.searchParams.get("date")?.trim() ?? "";
          const rawParty = Number(url.searchParams.get("partySize"));
          const partySize =
            Number.isInteger(rawParty) && rawParty > 0 ? Math.min(rawParty, 100) : undefined;
          if (!slug || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return Response.json({ error: "Missing slug or YYYY-MM-DD date" }, { status: 400 });
          }
          const area = url.searchParams.get("seatingAreaId") || undefined;
          if (area) z.string().uuid().parse(area);
          const result = await getPublicWidgetAvailability(slug, date, partySize, area);
          return Response.json(result);
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "Could not check availability" },
            { status: 400 },
          );
        }
      },
    },
  },
});
