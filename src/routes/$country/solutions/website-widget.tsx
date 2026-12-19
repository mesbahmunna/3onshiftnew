import { createFileRoute } from "@tanstack/react-router";
import { WebsiteWidgetSolutionView } from "@/components/marketing-views/solutions-views";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/$country/solutions/website-widget")({
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/solutions/website-widget",
      title: `Website Chat & Talk Widget | 3onShift ${region.name}`,
      description: `Customisable AI Chat and live browser Talk widget for ${region.countryAdjective} restaurants on WordPress, Wix, Shopify, or HTML.`,
    });
  },
  component: CountryWebsiteWidgetPage,
});

function CountryWebsiteWidgetPage() {
  const { country } = Route.useParams();
  return <WebsiteWidgetSolutionView region={getRegionByCode(country)} />;
}
