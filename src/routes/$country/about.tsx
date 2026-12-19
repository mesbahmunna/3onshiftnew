import { createFileRoute } from "@tanstack/react-router";
import { AboutView } from "@/components/marketing-views/about-view";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/$country/about")({
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/about",
      title: `About Us | 3onShift ${region.name}`,
      description:
        "Born in Australia. Making noise globally. Discover the story behind 3onShift — One AI. Three Tasks. Always on Shift.",
    });
  },
  component: CountryAboutPage,
});

function CountryAboutPage() {
  const { country } = Route.useParams();
  return <AboutView region={getRegionByCode(country)} />;
}
