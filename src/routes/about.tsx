import { createFileRoute } from "@tanstack/react-router";
import { AboutView } from "@/components/marketing-views/about-view";
import { DEFAULT_REGION } from "@/lib/regions";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Us | 3onShift" },
      {
        name: "description",
        content:
          "Born in Australia. Making noise globally. Discover the story behind 3onShift — One AI. Three Tasks. Always on Shift.",
      },
      { property: "og:title", content: "About Us | 3onShift" },
      {
        property: "og:description",
        content:
          "Born in Australia. Making noise globally. Discover the story behind 3onShift — One AI. Three Tasks. Always on Shift.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AboutView region={DEFAULT_REGION} />,
});
