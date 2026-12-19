import { createFileRoute } from "@tanstack/react-router";
import { PUBLIC_SITE_ORIGIN, renderSitemapXml } from "@/lib/regions";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const requestUrl = new URL(request.url);
        const origin =
          process.env["VITE_SITE_URL"]?.trim() || requestUrl.origin || PUBLIC_SITE_ORIGIN;
        return new Response(renderSitemapXml(origin), {
          status: 200,
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
