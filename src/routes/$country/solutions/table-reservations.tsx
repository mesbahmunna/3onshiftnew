import { createFileRoute } from "@tanstack/react-router";
import { TableReservationsSolutionView } from "@/components/marketing-views/solutions-views";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/$country/solutions/table-reservations")({
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/solutions/table-reservations",
      title: `Table Reservations & Embed | 3onShift ${region.name}`,
      description: `Embed a live table reservation calendar on your ${region.countryAdjective} restaurant website with slot limits and calendar sync.`,
    });
  },
  component: CountryTableReservationsPage,
});

function CountryTableReservationsPage() {
  const { country } = Route.useParams();
  return <TableReservationsSolutionView region={getRegionByCode(country)} />;
}
