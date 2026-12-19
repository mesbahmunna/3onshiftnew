import { createFileRoute } from "@tanstack/react-router";
import { DemoView } from "@/components/marketing-views/demo-view";
import { parseDemoMode, type DemoMode } from "@/lib/marketing-demo";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/$country/demo")({
  validateSearch: (search: Record<string, unknown>): { mode?: DemoMode } => {
    const mode = parseDemoMode(search["mode"]);
    return mode ? { mode } : {};
  },
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/demo",
      title: `Try the Live AI Demo | 3onShift ${region.name}`,
      description: `Try 3onShift yourself in ${region.name}: talk to the AI like a phone caller, chat to order on a website, or book a table at a demo restaurant.`,
    });
  },
  component: CountryDemoPage,
});

function CountryDemoPage() {
  const { country } = Route.useParams();
  const { mode } = Route.useSearch();
  return <DemoView region={getRegionByCode(country)} mode={mode} />;
}
