import { createFileRoute } from "@tanstack/react-router";
import { buildReservationEmbedScript } from "@/lib/widget-embed";
import { normaliseHexColor } from "@/lib/widget-theme";

export const Route = createFileRoute("/api/public/widget/reserve.js")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const slug = url.searchParams.get("restaurant")?.trim() ?? "";
        const rawColor = url.searchParams.get("color")?.trim();
        const color = rawColor ? normaliseHexColor(rawColor) : undefined;
        const script = buildReservationEmbedScript({
          origin: url.origin,
          slug,
          color,
        });
        return new Response(script, {
          status: 200,
          headers: {
            "content-type": "application/javascript; charset=utf-8",
            "cache-control": "public, max-age=300",
          },
        });
      },
    },
  },
});
