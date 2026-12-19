import { createFileRoute } from "@tanstack/react-router";
import { buildGhlInjectedEmbedJs } from "@/lib/ghl-widget";
import { getPublicGhlWebWidget } from "@/lib/ghl.server";
import { buildEmbedScript } from "@/lib/widget-embed";
import { contrastTextColor, normaliseHexColor, normaliseWidgetIcon } from "@/lib/widget-theme";

export const Route = createFileRoute("/api/public/widget/embed.js")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const slug = url.searchParams.get("restaurant")?.trim() ?? "";
        const ghlWidget = slug ? await getPublicGhlWebWidget(slug).catch(() => null) : null;

        if (ghlWidget) {
          const script = buildGhlInjectedEmbedJs({
            widgetId: ghlWidget.widgetId,
            scriptUrl: ghlWidget.scriptUrl,
          });
          return new Response(script, {
            status: 200,
            headers: {
              "content-type": "application/javascript; charset=utf-8",
              "cache-control": "public, max-age=60",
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
