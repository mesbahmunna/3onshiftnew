import { createFileRoute } from "@tanstack/react-router";
import { SolutionsHubView } from "@/components/marketing-views/solutions-views";
import { DEFAULT_REGION, buildSeoHead, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/solutions/")({
  head: ({ matches }) =>
    buildSeoHead({
      region: resolveRegionFromHeadMatches("au", matches),
      basePath: "/solutions",
      title: "Solutions | 3onShift",
      description:
        "Explore 3onShift solutions: AI Phone, Orders & Menu Setup, Website Chat & Talk Widget, and Inline Table Reservations for Australian venues.",
    }),
  component: () => <SolutionsHubView region={DEFAULT_REGION} />,
});
