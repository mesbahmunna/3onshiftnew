import { createFileRoute } from "@tanstack/react-router";
import { buildGhlInjectedEmbedJs } from "@/lib/ghl-widget";
import { getPublicWidgetDelivery } from "@/lib/ghl.server";
import { buildEmbedScript } from "@/lib/widget-embed";
import { contrastTextColor, normaliseHexColor, normaliseWidgetIcon } from "@/lib/widget-theme";

export const Route = createFileRoute("/api/public/widget/embed.js")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const slug = url.searchParams.get("restaurant")?.trim() ?? "";
        const delivery = slug
          ? await getPublicWidgetDelivery(slug).catch(() => ({ kind: "pending" as const }))
          : { kind: "pending" as const };

        if (delivery.kind === "ghl") {
          const script = buildGhlInjectedEmbedJs({
            widgetId: delivery.widget.widgetId,
            scriptUrl: delivery.widget.scriptUrl,
          });
          return new Response(script, {
            status: 200,
            headers: {
              "content-type": "application/javascript; charset=utf-8",
              "cache-control": "public, max-age=60",
            },
          });
        }

        if (delivery.kind === "pending") {
          return new Response("/* Website chat widget is pending activation. */", {
            status: 200,
            headers: {
              "content-type": "application/javascript; charset=utf-8",
              "cache-control": "no-store",
            },
          });
        }

        const color = normaliseHexColor(url.searchParams.get("color"));
        const textColor = contrastTextColor(color);
        const icon = normaliseWidgetIcon(url.searchParams.get("icon"));
        const rawLabel = url.searchParams.get("label");
        const label = rawLabel === null ? "Ask AI" : rawLabel.trim().slice(0, 28);
        const script = buildEmbedScript({
          origin: url.origin,
          slug,
          color,
          textColor,
          icon,
          label,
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
