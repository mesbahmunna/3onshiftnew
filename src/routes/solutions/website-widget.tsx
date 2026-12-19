import { createFileRoute } from "@tanstack/react-router";
import { WebsiteWidgetSolutionView } from "@/components/marketing-views/solutions-views";
import { DEFAULT_REGION, buildSeoHead, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/solutions/website-widget")({
  head: ({ matches }) =>
    buildSeoHead({
      region: resolveRegionFromHeadMatches("au", matches),
      basePath: "/solutions/website-widget",
      title: "Website Chat & Talk Widget | 3onShift Solutions",
      description:
        "Add a customisable AI Chat and live Talk widget to WordPress, Wix, Squarespace, Shopify, or HTML websites.",
    }),
  component: () => <WebsiteWidgetSolutionView region={DEFAULT_REGION} />,
});
