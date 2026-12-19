import { createFileRoute } from "@tanstack/react-router";
import { BookAppointmentView } from "@/components/marketing-views/book-view";
import { DEFAULT_REGION, buildSeoHead, resolveRegionFromHeadMatches } from "@/lib/regions";
import { parsePlanId, type SubscriptionPlanId } from "@/lib/subscription-rules";

export const Route = createFileRoute("/book")({
  validateSearch: (search: Record<string, unknown>): { plan?: SubscriptionPlanId } => {
    const plan = parsePlanId(search["plan"]);
    return plan ? { plan } : {};
  },
  head: ({ matches }) =>
    buildSeoHead({
      region: resolveRegionFromHeadMatches("au", matches),
      basePath: "/book",
      title: "Book a Free Demo | 3onShift",
      description:
        "Book a free personalised 3onShift demo for your restaurant: phone ordering, website ordering, table bookings and pricing. Pick a time that suits you in the calendar.",
    }),
  component: BookPage,
});

function BookPage() {
  const { plan } = Route.useSearch();
  return <BookAppointmentView region={DEFAULT_REGION} plan={plan} />;
}
