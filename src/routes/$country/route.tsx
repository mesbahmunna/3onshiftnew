import { createFileRoute, notFound, Outlet, redirect } from "@tanstack/react-router";
import { getRegionByCode, isCountryPrefixSlug, stripCountryPrefix } from "@/lib/regions";

export const Route = createFileRoute("/$country")({
  beforeLoad: ({ params, location }) => {
    const slug = params.country.toLowerCase();
    if (slug === "au") {
      throw redirect({
        href: stripCountryPrefix(location.pathname) + location.searchStr,
        statusCode: 301,
        replace: true,
      });
    }
    if (!isCountryPrefixSlug(slug)) {
      throw notFound();
    }
    return { region: getRegionByCode(slug) };
  },
  component: () => <Outlet />,
});
