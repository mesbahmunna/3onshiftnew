import { createFileRoute } from "@tanstack/react-router";
import { SolutionsHubView } from "@/components/marketing-views/solutions-views";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/$country/solutions/")({
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/solutions",
      title: `Solutions | 3onShift ${region.name}`,
      description: `Explore 3onShift restaurant solutions in ${region.name}: AI Phone Ordering, Website Chat & Talk Widget, and Inline Table Reservations.`,
    });
  },
  component: CountrySolutionsHubPage,
});

function CountrySolutionsHubPage() {
  const { country } = Route.useParams();
  return <SolutionsHubView region={getRegionByCode(country)} />;
}
