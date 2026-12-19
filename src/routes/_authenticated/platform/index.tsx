import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { DashboardPage } from "@/components/admin-dashboard/dashboard-page";
import { adminCan } from "@/lib/admin";
import { getAdminAccess } from "@/lib/admin.functions";
import { parseOverviewPeriod } from "@/lib/admin-overview";
import {
  type DashboardSearch,
  type DashboardSearchPatch,
  cleanDashboardSearch,
  parseReportDate,
  parseReportMode,
  parseReportTab,
  parseReportTimezone,
} from "@/lib/admin-reporting";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/_authenticated/platform/")({
  validateSearch: (search: Record<string, unknown>): DashboardSearch => {
    const restaurant = search["restaurant"];
    return cleanDashboardSearch({
      tab: parseReportTab(search["tab"]),
      range: parseOverviewPeriod(search["range"]),
      from: parseReportDate(search["from"]),
      to: parseReportDate(search["to"]),
      tz: parseReportTimezone(search["tz"]),
      mode: parseReportMode(search["mode"]),
      restaurant: typeof restaurant === "string" && UUID.test(restaurant) ? restaurant : undefined,
    });
  },
  head: () => ({
    meta: [
      { title: "Platform overview | 3onShift" },
      { name: "description", content: "Review 3onShift restaurant activity and service health." },
      { property: "og:title", content: "Platform overview | 3onShift" },
      { property: "og:description", content: "Review 3onShift restaurant activity and service health." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminOverviewPage,
});

function AdminOverviewPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const access = useQuery({ queryKey: ["admin-access"], queryFn: () => getAdminAccess(), staleTime: 60_000, retry: false });
  const update = (patch: DashboardSearchPatch) =>
    void navigate({ to: ".", search: (prev) => cleanDashboardSearch({ ...prev, ...patch }), replace: true });
  return (
    <DashboardPage
      search={search}
      update={update}
      isFull={access.data?.level ? adminCan(access.data.level, "finance") : false}
    />
  );
}
