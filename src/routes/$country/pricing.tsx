import { createFileRoute } from "@tanstack/react-router";
import { PricingView } from "@/components/marketing-views/pricing-view";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/$country/pricing")({
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/pricing",
      title: `Pricing (${region.currency}) | 3onShift ${region.name}`,
      description: `Simple monthly ${region.currency} pricing for restaurants in ${region.name} (${region.taxLabel}): Starter, Growth and Complete plans with 0% order commission.`,
    });
  },
  component: CountryPricingPage,
});

function CountryPricingPage() {
  const { country } = Route.useParams();
  return <PricingView region={getRegionByCode(country)} />;
}
