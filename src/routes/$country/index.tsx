import { createFileRoute } from "@tanstack/react-router";
import { HomeView } from "@/components/marketing-views/home-view";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/$country/")({
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/",
      title: `3onShift ${region.name} | AI that takes orders and books tables`,
      description: `3onShift answers your restaurant’s calls, takes ${region.pickupWord} and delivery orders, chats on your website, and books tables in ${region.name} on monthly ${region.currency} plans with 0% commission.`,
    });
  },
  component: CountryHomePage,
});

function CountryHomePage() {
  const { country } = Route.useParams();
  return <HomeView region={getRegionByCode(country)} />;
}
