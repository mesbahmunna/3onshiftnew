import { createFileRoute } from "@tanstack/react-router";
import { FaqView } from "@/components/marketing-views/faq-view";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/$country/faq")({
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/faq",
      title: `FAQs | 3onShift ${region.name}`,
      description:
        "Answers to 30 common questions about 3onShift AI phone ordering, website ordering, table bookings, payments, kitchen tickets, and monthly pricing.",
    });
  },
  component: CountryFaqPage,
});

function CountryFaqPage() {
  const { country } = Route.useParams();
  return <FaqView region={getRegionByCode(country)} />;
}
