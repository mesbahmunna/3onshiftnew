import { createFileRoute } from "@tanstack/react-router";
import { AiPhoneReceptionistView } from "@/components/marketing-views/solutions-views";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/$country/solutions/ai-phone-receptionist")({
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/solutions/ai-phone-receptionist",
      title: `AI Phone, Orders & Menu Setup | 3onShift ${region.name}`,
      description: `24/7 AI phone receptionist, validated ${region.pickupWord} & delivery ordering with kitchen tickets, and AI menu import for ${region.countryAdjective} venues.`,
    });
  },
  component: CountryAiPhonePage,
});

function CountryAiPhonePage() {
  const { country } = Route.useParams();
  return <AiPhoneReceptionistView region={getRegionByCode(country)} />;
}
