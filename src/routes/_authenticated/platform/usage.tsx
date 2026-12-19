import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  OVERVIEW_PERIODS,
  OVERVIEW_PERIOD_LABELS,
  type OverviewPeriod,
  parseOverviewPeriod,
} from "@/lib/admin-overview";
import { getAdminUsage } from "@/lib/admin-usage.functions";

export const Route = createFileRoute("/_authenticated/platform/usage")({
  validateSearch: (search: Record<string, unknown>): { range?: OverviewPeriod } => {
    const range = parseOverviewPeriod(search["range"]);
    return range === "7d" ? {} : { range };
  },
  head: () => ({
    meta: [
      { title: "AI usage | 3onShift" },
      { name: "description", content: "AI call minutes used by each restaurant." },
      { property: "og:title", content: "AI usage | 3onShift" },
      { property: "og:description", content: "AI call minutes used by each restaurant." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminUsagePage,
});

function AdminUsagePage() {
  const period = Route.useSearch().range ?? "7d";
  const query = useQuery({
    queryKey: ["admin-usage", period],
    queryFn: () => getAdminUsage({ data: { period } }),
    placeholderData: (previous) => previous,
  });
  const data = query.data;
  const unusual = data?.rows.filter((row) => row.unusual) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Costs</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">AI usage</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Call minutes the AI spent for each restaurant, test calls included. 3onShift covers
            these costs.
          </p>
        </div>
        <div
          className="flex gap-1 rounded-full border bg-card p-1"
          role="group"
          aria-label="Period"
        >
          {OVERVIEW_PERIODS.map((option) => (
            <Button
              key={option}
              asChild
              size="sm"
              variant={option === period ? "default" : "ghost"}
              className="rounded-full"
            >
              <Link
                to="/platform/usage"
                search={option === "7d" ? {} : { range: option }}
                activeOptions={{ exact: true, includeSearch: true }}
              >
                {OVERVIEW_PERIOD_LABELS[option]}
              </Link>
            </Button>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-20">
          <LoaderCircle className="size-7 animate-spin text-primary" />
        </div>
      ) : query.error || !data ? (
        <div className="rounded-2xl border bg-card p-6 text-sm text-destructive">
          AI usage could not be loaded.
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border bg-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                AI minutes
              </p>
              <p className="mt-3 text-2xl font-semibold">{data.totalMinutes}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.previousTotalMinutes} in the period before
              </p>
            </div>
            <div className="rounded-2xl border bg-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Calls
              </p>
              <p className="mt-3 text-2xl font-semibold">{data.totalCalls}</p>
              <p className="mt-1 text-xs text-muted-foreground">Real and test calls</p>
            </div>
            <div className="rounded-2xl border bg-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Unusual usage
              </p>
              <p className="mt-3 text-2xl font-semibold">{unusual.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Minutes at least doubled and grew by 10 or more
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Restaurant</TableHead>
                  <TableHead className="text-right">Calls</TableHead>
                  <TableHead className="text-right">AI minutes</TableHead>
                  <TableHead className="text-right">Period before</TableHead>
                  <TableHead className="text-right">Share</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link
                        to="/platform/restaurants/$restaurantId"
                        params={{ restaurantId: row.id }}
                        className="font-medium hover:underline"
                      >
                        {row.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {row.hasNumber ? "Has AI number" : "No AI number"}
                        {row.aiPaused && " · AI paused"}
                      </p>
                      {row.unusual && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-destructive">
                          <AlertTriangle className="size-3.5" /> Unusual jump in minutes
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.calls}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {row.minutes}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {row.previousMinutes}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {data.totalMinutes > 0
                        ? `${Math.round((row.minutes / data.totalMinutes) * 100)}%`
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
