import { createFileRoute } from "@tanstack/react-router";
import { AiPhoneReceptionistView } from "@/components/marketing-views/solutions-views";
import { DEFAULT_REGION, buildSeoHead, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/solutions/ai-phone-receptionist")({
  head: ({ matches }) =>
    buildSeoHead({
      region: resolveRegionFromHeadMatches("au", matches),
      basePath: "/solutions/ai-phone-receptionist",
      title: "AI Phone, Orders & Menu Setup | 3onShift Solutions",
      description:
        "24/7 Australian AI phone receptionist, validated pickup & delivery ordering with kitchen tickets, and AI PDF/photo menu import in 4 guided steps.",
    }),
  component: () => <AiPhoneReceptionistView region={DEFAULT_REGION} />,
});
