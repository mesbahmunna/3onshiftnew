import { createFileRoute } from "@tanstack/react-router";
import { DemoView } from "@/components/marketing-views/demo-view";
import { parseDemoMode, type DemoMode } from "@/lib/marketing-demo";
import { DEFAULT_REGION, buildSeoHead, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/demo")({
  validateSearch: (search: Record<string, unknown>): { mode?: DemoMode } => {
    const mode = parseDemoMode(search["mode"]);
    return mode ? { mode } : {};
  },
  head: ({ matches }) =>
    buildSeoHead({
      region: resolveRegionFromHeadMatches("au", matches),
      basePath: "/demo",
      title: "Try the Live AI Demo | 3onShift",
      description:
        "Try 3onShift yourself: talk to the AI like a phone caller, chat to order on a website, or book a table at a demo restaurant.",
    }),
  component: DemoPage,
});

function DemoPage() {
  const { mode } = Route.useSearch();
  return <DemoView region={DEFAULT_REGION} mode={mode} />;
}
