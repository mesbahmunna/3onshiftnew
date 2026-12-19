import { createFileRoute } from "@tanstack/react-router";
import { HomeView } from "@/components/marketing-views/home-view";
import { DEFAULT_REGION, buildSeoHead, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/")({
  head: ({ matches }) =>
    buildSeoHead({
      region: resolveRegionFromHeadMatches("au", matches),
      basePath: "/",
      title: "3onShift | AI that takes orders and books tables",
      description:
        "3onShift answers your restaurant’s calls, takes pickup and delivery orders, chats on your website, and books tables on a monthly AUD plan with 0% order commission.",
    }),
  component: () => <HomeView region={DEFAULT_REGION} />,
});
