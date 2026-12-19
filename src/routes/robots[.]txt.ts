import { createFileRoute } from "@tanstack/react-router";
import { PUBLIC_SITE_ORIGIN, renderRobotsTxt } from "@/lib/regions";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const requestUrl = new URL(request.url);
        const origin =
          process.env["VITE_SITE_URL"]?.trim() || requestUrl.origin || PUBLIC_SITE_ORIGIN;
        return new Response(renderRobotsTxt(origin), {
          status: 200,
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
