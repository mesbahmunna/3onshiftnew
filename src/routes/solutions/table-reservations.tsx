import { createFileRoute } from "@tanstack/react-router";
import { TableReservationsSolutionView } from "@/components/marketing-views/solutions-views";
import { DEFAULT_REGION, buildSeoHead, resolveRegionFromHeadMatches } from "@/lib/regions";

export const Route = createFileRoute("/solutions/table-reservations")({
  head: ({ matches }) =>
    buildSeoHead({
      region: resolveRegionFromHeadMatches("au", matches),
      basePath: "/solutions/table-reservations",
      title: "Table Reservations & Embed | 3onShift Solutions",
      description:
        "Embed a live table reservation calendar on your website with Lunch/Dinner time slots, overlap capacity checks, and Google Calendar exports.",
    }),
  component: () => <TableReservationsSolutionView region={DEFAULT_REGION} />,
});
