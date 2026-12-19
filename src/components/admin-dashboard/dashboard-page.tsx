import { type ReactNode, useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OVERVIEW_PERIODS, OVERVIEW_PERIOD_LABELS, PLATFORM_TIMEZONE } from "@/lib/admin-overview";
import {
  type DashboardSearch,
  type DashboardSearchPatch,
  REPORT_MODES,
  REPORT_MODE_LABELS,
  REPORT_TIMEZONES,
  type ReportTab,
  parseReportTimezone,
} from "@/lib/admin-reporting";
import {
  getBusinessReport,
  getHealthReport,
  getOperationsReport,
  listAdminRestaurantNames,
} from "@/lib/admin-reporting.functions";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type BusinessReport, BusinessTab } from "./business-tab";
import { type HealthReport, HealthTab } from "./health-tab";
import { type OperationsReport, OperationsTab } from "./operations-tab";

const TABS: { id: ReportTab; label: string; fullOnly?: true }[] = [
  { id: "operations", label: "Operations" },
  { id: "business", label: "Business overview", fullOnly: true },
  { id: "health", label: "AI & system health" },
];
const selectClass =
  "h-9 min-w-0 rounded-full border bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring";
const REFRESH_MS = 60_000;

export type ReportFilterInput = Parameters<typeof getOperationsReport>[0]["data"];
/** Where the page gets its figures. The route uses the server reports; checks pass sample data. */
export type DashboardSource = {
  operations: (filters: ReportFilterInput) => Promise<OperationsReport>;
  business: (filters: ReportFilterInput) => Promise<BusinessReport>;
  health: (restaurantId: string | undefined) => Promise<HealthReport>;
  restaurants: () => Promise<{ id: string; name: string; suburb: string; state: string }[]>;
};
const serverSource: DashboardSource = {
  operations: (filters) => getOperationsReport({ data: filters }),
  business: (filters) => getBusinessReport({ data: filters }),
  health: (restaurantId) => getHealthReport({ data: restaurantId ? { restaurantId } : {} }),
  restaurants: () => listAdminRestaurantNames(),
};

export function DashboardPage({
  search,
  update,
  isFull,
  source = serverSource,
}: {
  search: DashboardSearch;
  update: (patch: DashboardSearchPatch) => void;
  /** Full admins also get the Business overview tab; the server checks this again. */
  isFull: boolean;
  source?: DashboardSource;
}) {
  const requested = search.tab ?? "operations";
  // A support admin who opens a Business link lands on Operations; the server refuses the data anyway.
  const tab: ReportTab = requested === "business" && !isFull ? "operations" : requested;
  const period = search.range ?? "7d";
  const timeZone = search.tz ?? PLATFORM_TIMEZONE;
  const mode = search.mode ?? "live";
  const custom = Boolean(search.from && search.to);
  const filters = {
    period,
    timeZone,
    mode,
    ...(search.from && search.to ? { from: search.from, to: search.to } : {}),
    ...(search.restaurant ? { restaurantId: search.restaurant } : {}),
  };
  const shared = { refetchInterval: REFRESH_MS, placeholderData: keepPreviousData, retry: 1 } as const;
  const operations = useQuery({
    queryKey: ["admin-report", "operations", filters],
    queryFn: () => source.operations(filters),
    enabled: tab === "operations",
    ...shared,
  });
  const business = useQuery({
    queryKey: ["admin-report", "business", filters],
    queryFn: () => source.business(filters),
    enabled: tab === "business" && isFull,
    ...shared,
  });
  const health = useQuery({
    queryKey: ["admin-report", "health", search.restaurant ?? null],
    queryFn: () => source.health(search.restaurant),
    enabled: tab === "health",
    ...shared,
  });
  const restaurants = useQuery({ queryKey: ["admin-restaurant-names"], queryFn: source.restaurants, staleTime: 5 * 60_000 });
  const active = tab === "operations" ? operations : tab === "business" ? business : health;

  const [fromInput, setFromInput] = useState(search.from ?? "");
  const [toInput, setToInput] = useState(search.to ?? "");
  useEffect(() => {
    setFromInput(search.from ?? "");
    setToInput(search.to ?? "");
  }, [search.from, search.to]);
  const datesValid = fromInput !== "" && toInput !== "" && fromInput <= toInput;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Overview</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Platform command centre</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            How every restaurant is doing, and what needs your attention.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {active.dataUpdatedAt > 0
              ? `Last successful refresh ${formatDateTime(new Date(active.dataUpdatedAt).toISOString(), timeZone)} · refreshes every 60 seconds`
              : "Not loaded yet"}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void active.refetch()} disabled={active.isFetching}>
            {active.isFetching ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
            Refresh
          </Button>
        </div>
      </div>

      <div role="tablist" aria-label="Dashboard sections" className="flex gap-1 overflow-x-auto border-b">
        {TABS.filter((item) => !item.fullOnly || isFull).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => update({ tab: item.id })}
            role="tab"
            aria-selected={tab === item.id}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium",
              tab === item.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border bg-card p-4">
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          {tab !== "health" && (
            <>
              <Field label="Period">
                <div className="flex flex-wrap gap-1 rounded-full border bg-background p-1" role="group" aria-label="Period">
                  {OVERVIEW_PERIODS.map((option) => (
                    <Button
                      key={option}
                      type="button"
                      size="sm"
                      variant={!custom && option === period ? "default" : "ghost"}
                      aria-pressed={!custom && option === period}
                      className="rounded-full"
                      onClick={() => update({ range: option, from: undefined, to: undefined })}
                    >
                      {OVERVIEW_PERIOD_LABELS[option]}
                    </Button>
                  ))}
                </div>
              </Field>
              <Field label="Or choose dates">
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (datesValid) update({ from: fromInput, to: toInput });
                  }}
                >
                  <Input type="date" aria-label="From date" value={fromInput} max={toInput || undefined} onChange={(event) => setFromInput(event.target.value)} className="h-9 w-auto rounded-full" />
                  <span className="text-sm text-muted-foreground">to</span>
                  <Input type="date" aria-label="To date" value={toInput} min={fromInput || undefined} onChange={(event) => setToInput(event.target.value)} className="h-9 w-auto rounded-full" />
                  <Button type="submit" size="sm" variant={custom ? "default" : "outline"} className="rounded-full" disabled={!datesValid}>
                    Apply dates
                  </Button>
                </form>
              </Field>
              <Field label="Records">
                <div className="flex gap-1 rounded-full border bg-background p-1" role="group" aria-label="Records">
                  {REPORT_MODES.map((option) => (
                    <Button
                      key={option}
                      type="button"
                      size="sm"
                      variant={option === mode ? "default" : "ghost"}
                      aria-pressed={option === mode}
                      className="rounded-full"
                      onClick={() => update({ mode: option })}
                    >
                      {REPORT_MODE_LABELS[option]}
                    </Button>
                  ))}
                </div>
              </Field>
            </>
          )}
          <Field label="Time zone" htmlFor="report-timezone">
            <select id="report-timezone" className={selectClass} value={timeZone} onChange={(event) => update({ tz: parseReportTimezone(event.target.value) })}>
              {REPORT_TIMEZONES.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replace("_", " ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Restaurant" htmlFor="report-restaurant">
            <select
              id="report-restaurant"
              className={cn(selectClass, "max-w-[16rem]")}
              value={search.restaurant ?? ""}
              onChange={(event) => update({ restaurant: event.target.value || undefined })}
            >
              <option value="">All restaurants</option>
              {(restaurants.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {restaurants.error && (
          <p className="mt-3 text-xs text-destructive">
            The restaurant list could not be loaded.{" "}
            <button type="button" className="underline" onClick={() => void restaurants.refetch()}>
              Try again
            </button>
          </p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          {tab === "health"
            ? "Service health always uses real records up to now; times are shown in the chosen time zone."
            : `${mode === "live" ? "Real records only; practice calls and test orders are left out." : mode === "test" ? "Practice calls and test records only." : "Real and test records together."} Days start at midnight in ${timeZone.replace("_", " ")}${custom ? "." : " and the period includes today so far."}`}
        </p>
      </div>

      {active.isError && active.data !== undefined && (
        <div role="alert" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-destructive bg-destructive/10 p-4 text-sm">
          <p className="flex min-w-0 items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <span className="min-w-0">
              The last refresh failed at {formatDateTime(new Date(active.errorUpdatedAt).toISOString(), timeZone)}. The figures below are
              from the last successful refresh.
            </span>
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => void active.refetch()} disabled={active.isFetching}>
            Retry
          </Button>
        </div>
      )}

      {active.data === undefined ? (
        active.isError ? (
          <div role="alert" className="rounded-2xl border bg-card p-6 text-sm">
            <p className="font-semibold text-destructive">This section could not be loaded.</p>
            <p className="mt-1 text-muted-foreground">{active.error instanceof Error ? active.error.message : "Please try again."}</p>
            <Button type="button" size="sm" className="mt-4" onClick={() => void active.refetch()} disabled={active.isFetching}>
              {active.isFetching && <LoaderCircle className="animate-spin" />} Retry
            </Button>
          </div>
        ) : (
          <div className="flex justify-center py-20" role="status" aria-label="Loading">
            <LoaderCircle className="size-7 animate-spin text-primary" />
          </div>
        )
      ) : (
        <div className={cn(active.isPlaceholderData && "opacity-60")} aria-busy={active.isPlaceholderData}>
          {tab === "operations" && operations.data && <OperationsTab data={operations.data} timeZone={timeZone} />}
          {tab === "business" && business.data && <BusinessTab data={business.data} />}
          {tab === "health" && health.data && <HealthTab data={health.data} timeZone={timeZone} />}
        </div>
      )}
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </label>
      ) : (
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      )}
      {children}
    </div>
  );
}
