import { createFileRoute } from "@tanstack/react-router";
import { PricingView } from "@/components/marketing-views/pricing-view";
import { DEFAULT_REGION, buildSeoHead, resolveRegionFromHeadMatches } from "@/lib/regions";
import { SUBSCRIPTION_PLANS } from "@/lib/subscription-rules";
import { getPublicPlans } from "@/lib/subscriptions.functions";

const fallbackPlans = SUBSCRIPTION_PLANS.map((plan) => ({
  id: plan.id,
  monthlyCents: plan.monthlyCents,
}));

export const Route = createFileRoute("/pricing")({
  loader: async () => {
    try {
      return { plans: await getPublicPlans() };
    } catch {
      return { plans: fallbackPlans };
    }
  },
  head: ({ matches }) =>
    buildSeoHead({
      region: resolveRegionFromHeadMatches("au", matches),
      basePath: "/pricing",
      title: "Pricing | 3onShift",
      description:
        "Simple monthly AUD pricing for Australian restaurants, Ex GST: Starter, Growth and Complete plans with no order commissions.",
    }),
  component: PricingPage,
});

function PricingPage() {
  const { plans } = Route.useLoaderData();
  return <PricingView region={DEFAULT_REGION} audPlans={plans} />;
}
