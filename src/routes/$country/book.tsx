import { createFileRoute } from "@tanstack/react-router";
import { BookAppointmentView } from "@/components/marketing-views/book-view";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";
import { parsePlanId, type SubscriptionPlanId } from "@/lib/subscription-rules";

export const Route = createFileRoute("/$country/book")({
  validateSearch: (search: Record<string, unknown>): { plan?: SubscriptionPlanId } => {
    const plan = parsePlanId(search["plan"]);
    return plan ? { plan } : {};
  },
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/book",
      title: `Book a Free Demo | 3onShift ${region.name}`,
      description: `Book a free personalised 3onShift demo for your ${region.countryAdjective} venue: phone ordering, website ordering, table bookings and ${region.currency} pricing.`,
    });
  },
  component: CountryBookPage,
});

function CountryBookPage() {
  const { country } = Route.useParams();
  const { plan } = Route.useSearch();
  return <BookAppointmentView region={getRegionByCode(country)} plan={plan} />;
}
