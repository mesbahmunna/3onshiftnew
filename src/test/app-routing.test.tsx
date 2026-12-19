import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { SOLUTIONS } from "@/lib/marketing-data";
import { COUNTRY_PREFIXES, PUBLIC_MARKETING_PATHS, localizePath } from "@/lib/regions";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches Home, Solutions, Pricing, Contact Us, Book, country routes, and SEO endpoints", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const paths = [
      ...PUBLIC_MARKETING_PATHS,
      ...SOLUTIONS.map((s) => s.to),
      ...COUNTRY_PREFIXES.flatMap((country) =>
        PUBLIC_MARKETING_PATHS.map((p) => localizePath(p, country)),
      ),
      "/robots.txt",
      "/sitemap.xml",
    ];
    for (const path of paths) {
      const matches = router.matchRoutes(path);
      expect(matches.at(-1)?.routeId, `Route missing for ${path}`).not.toBe(rootRouteId);
    }
  });
});
