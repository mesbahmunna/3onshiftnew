import { useQuery } from "@tanstack/react-query";
import { useMatches } from "@tanstack/react-router";
import {
  applyRegionalPlanPrices,
  getRegionByCode,
  type RegionCode,
  type RegionConfig,
  type RegionalPricingOverrides,
} from "@/lib/regions";
import { getPublicRegionalPlans } from "@/lib/subscriptions.functions";

/**
 * Resolves live admin-configured country plan prices seamlessly on top of SSR root loader data.
 */
export function useResolvedRegion(regionOrCode: RegionConfig | RegionCode): RegionConfig {
  const base = typeof regionOrCode === "string" ? getRegionByCode(regionOrCode) : regionOrCode;
  const matches = useMatches();
  const rootOverrides = (
    matches[0]?.loaderData as { regionalOverrides?: RegionalPricingOverrides } | undefined
  )?.regionalOverrides;

  const { data: liveOverrides } = useQuery({
    queryKey: ["public-regional-plans"],
    queryFn: () => getPublicRegionalPlans(),
    initialData: rootOverrides,
    staleTime: 60_000,
  });

  return applyRegionalPlanPrices(base, liveOverrides ?? rootOverrides);
}
