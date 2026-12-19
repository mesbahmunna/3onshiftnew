import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Money } from "@/lib/finance-rules";
import { adminRefreshPayoutAccount, getAdminFinance } from "@/lib/finance.functions";
import { formatDateTime, formatMoney } from "@/lib/format";
import { type PaymentsEnv, type PayoutState, paymentsEnvFromToken } from "@/lib/payout-rules";
import { cn } from "@/lib/utils";

const defaultEnvironment =
  paymentsEnvFromToken(import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"]) ?? "sandbox";

export const Route = createFileRoute("/_authenticated/platform/finance")({
  validateSearch: (search: Record<string, unknown>): { mode?: PaymentsEnv } => {
    const mode = search["mode"];
    return mode === "sandbox" || mode === "live" ? { mode } : {};
  },
  head: () => ({
    meta: [
      { title: "Platform finance | 3onShift" },
      {
        name: "description",
        content: "3onShift's balance and every restaurant's payout account status.",
      },
      { property: "og:title", content: "Platform finance | 3onShift" },
      {
        property: "og:description",
        content: "3onShift's balance and every restaurant's payout account status.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminFinancePage,
});

const stateCopy: Record<PayoutState, { label: string; className: string }> = {
  ready: { label: "Verified", className: "bg-primary/10 text-primary" },
  in_review: { label: "Being checked", className: "bg-secondary text-secondary-foreground" },
  action_needed: { label: "Needs action", className: "bg-destructive/10 text-destructive" },
  incomplete: { label: "Setup not finished", className: "bg-secondary text-secondary-foreground" },
  not_started: { label: "Not started", className: "bg-muted text-muted-foreground" },
};

const modeLabel: Record<PaymentsEnv, string> = { sandbox: "Test", live: "Live" };

function money(totals: Money[]) {
  if (totals.length === 0) return formatMoney(0, "aud");
  return totals.map((total) => formatMoney(total.cents, total.currency)).join(" + ");
}

function AdminFinancePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const environment = search.mode ?? defaultEnvironment;
  const queryClient = useQueryClient();
  const refresh = useServerFn(adminRefreshPayoutAccount);
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const queryKey = ["admin-finance", environment];
  const query = useQuery({ queryKey, queryFn: () => getAdminFinance({ data: { environment } }) });

  async function refreshOne(restaurantId: string) {
    if (refreshing) return;
    setRefreshing(restaurantId);
    try {
      const result = await refresh({ data: { restaurantId, environment } });
      if ("error" in result) toast.error(result.error);
      else toast.success("Status refreshed from Stripe");
      await queryClient.invalidateQueries({ queryKey });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Refresh failed");
    } finally {
      setRefreshing(null);
    }
  }

  const rows = query.data?.restaurants ?? [];
  const count = (...states: PayoutState[]) =>
    rows.filter((row) => states.includes(row.state)).length;
  const summary = [
    { label: "Verified", value: count("ready") },
    { label: "In progress", value: count("incomplete", "in_review") },
    { label: "Need action", value: count("action_needed") },
    { label: "Not started", value: count("not_started") },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Money</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Finance</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            3onShift's balance with Stripe and each restaurant's payout account. Test and live are
            kept separate.
          </p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Payment mode">
          {(["sandbox", "live"] as const).map((mode) => (
            <Button
              key={mode}
              size="sm"
              variant={mode === environment ? "default" : "outline"}
              aria-pressed={mode === environment}
              onClick={() =>
                void navigate({ to: ".", search: mode === defaultEnvironment ? {} : { mode } })
              }
            >
              {modeLabel[mode]}
            </Button>
          ))}
        </div>
      </div>

      {query.isPending ? (
        <div className="flex justify-center py-20">
          <LoaderCircle className="size-7 animate-spin text-primary" aria-label="Loading finance" />
        </div>
      ) : query.isError ? (
        <div className="space-y-3 rounded-2xl border bg-card p-6 text-sm">
          <p className="text-destructive">
            {query.error instanceof Error ? query.error.message : "Could not load finance"}
          </p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <section aria-label="3onShift balance" className="grid gap-4 sm:grid-cols-2">
            {query.data.platform ? (
              <>
                <div className="rounded-2xl border bg-card p-5">
                  <p className="text-sm font-medium text-muted-foreground">
                    3onShift available ({modeLabel[environment]})
                  </p>
                  <p className="mt-3 text-2xl font-semibold tracking-tight">
                    {money(query.data.platform.available)}
                  </p>
                </div>
                <div className="rounded-2xl border bg-card p-5">
                  <p className="text-sm font-medium text-muted-foreground">
                    3onShift on the way ({modeLabel[environment]})
                  </p>
                  <p className="mt-3 text-2xl font-semibold tracking-tight">
                    {money(query.data.platform.pending)}
                  </p>
                </div>
              </>
            ) : (
              <p role="alert" className="rounded-xl bg-muted px-4 py-3 text-sm sm:col-span-2">
                {query.data.platformError}
              </p>
            )}
          </section>

          <section
            aria-label="Payout accounts summary"
            className="grid grid-cols-2 gap-4 xl:grid-cols-4"
          >
            {summary.map((item) => (
              <div key={item.label} className="rounded-2xl border bg-card p-5">
                <p className="text-sm font-medium text-muted-foreground">{item.label}</p>
                <p className="mt-3 text-2xl font-semibold tracking-tight">{item.value}</p>
              </div>
            ))}
          </section>

          <section aria-labelledby="accounts-heading" className="rounded-2xl border bg-card">
            <h2 id="accounts-heading" className="border-b px-5 py-4 text-base font-semibold">
              Restaurant payout accounts
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Restaurant</th>
                    <th className="px-5 py-3 font-semibold">Payout status</th>
                    <th className="px-5 py-3 font-semibold">Missing details</th>
                    <th className="px-5 py-3 font-semibold">Bank</th>
                    <th className="px-5 py-3 font-semibold">Last checked</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t">
                      <td className="px-5 py-3 font-medium">
                        <Link
                          to="/platform/restaurants/$restaurantId"
                          params={{ restaurantId: row.id }}
                          className="underline-offset-4 hover:underline"
                        >
                          {row.name}
                        </Link>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-semibold",
                            stateCopy[row.state].className,
                          )}
                        >
                          {stateCopy[row.state].label}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {row.outstanding > 0 ? row.outstanding : "—"}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {row.bankLast4 ? `Ending ${row.bankLast4}` : "—"}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {row.checkedAt ? formatDateTime(row.checkedAt) : "—"}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {row.state !== "not_started" && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={refreshing !== null}
                            onClick={() => void refreshOne(row.id)}
                            aria-label={`Refresh ${row.name} from Stripe`}
                          >
                            {refreshing === row.id ? (
                              <LoaderCircle className="animate-spin" />
                            ) : (
                              <RefreshCw />
                            )}{" "}
                            Refresh
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 0 && (
              <p className="px-5 py-10 text-center text-sm text-muted-foreground">
                No restaurants yet.
              </p>
            )}
          </section>

          <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
            Guest payments aren't switched on yet, so sales, refunds and commission will appear here
            once online order payment is built.
          </p>
        </>
      )}
    </div>
  );
}
