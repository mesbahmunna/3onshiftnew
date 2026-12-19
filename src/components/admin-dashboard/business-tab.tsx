import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePercent } from "@/lib/admin-overview";
import {
  type CostModel,
  type MoneyCount,
  type UsageLevel,
  USAGE_LEVEL_LABELS,
  exGstCents,
  hasCostModel,
  profitabilityCsv,
  profitabilityRows,
  sortRows,
} from "@/lib/admin-reporting";
import type { getBusinessReport } from "@/lib/admin-reporting.functions";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatAud } from "@/lib/format";
import { Kpi, Panel, Pill, type Sort, SortHead, Warnings, headRow, pct, plural, tableClass, td, th } from "./shared";

export type BusinessReport = Awaited<ReturnType<typeof getBusinessReport>>;
type SortKey =
  | "name"
  | "package"
  | "listExGstCents"
  | "aiMinutes"
  | "textsSent"
  | "orders"
  | "paidOnlineCents"
  | "costCents"
  | "marginCents"
  | "costShare";

const STORAGE_KEY = "3onshift-admin-cost-model";
const RATES = [
  { key: "perMinuteCents", label: "AI talk time, cents per minute", scale: 1 },
  { key: "perSmsCents", label: "Customer text, cents each", scale: 1 },
  { key: "numberMonthlyCents", label: "AI number, dollars per month", scale: 100 },
] as const;
type RateInputs = Record<(typeof RATES)[number]["key"], string>;
const EMPTY_RATES: RateInputs = { perMinuteCents: "", perSmsCents: "", numberMonthlyCents: "" };
const levelTone: Record<UsageLevel, "plain" | "good" | "warn" | "bad" | "strong"> = {
  unknown: "plain",
  ok: "good",
  watch: "warn",
  warning: "bad",
  over: "strong",
};
const money = (cents: number | null, missing = "Not known") => (cents === null ? missing : formatAud(cents));

function toModel(inputs: RateInputs): CostModel {
  const read = (key: keyof RateInputs, scale: number) => {
    const value = Number(inputs[key]);
    return inputs[key].trim() !== "" && Number.isFinite(value) && value >= 0 ? value * scale : null;
  };
  return {
    perMinuteCents: read("perMinuteCents", 1),
    perSmsCents: read("perSmsCents", 1),
    numberMonthlyCents: read("numberMonthlyCents", 100),
  };
}

export function BusinessTab({ data }: { data: BusinessReport }) {
  const [rates, setRates] = useState<RateInputs>(EMPTY_RATES);
  const [sort, setSort] = useState<Sort<SortKey>>({ key: "aiMinutes", direction: "desc" });
  // Rates are kept in this browser only; they are never saved to the platform.
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<RateInputs> | null;
      if (saved) setRates({ ...EMPTY_RATES, ...saved });
    } catch {
      // A damaged saved value is ignored.
    }
  }, []);
  const changeRate = (key: keyof RateInputs, value: string) => {
    const next = { ...rates, [key]: value };
    setRates(next);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const model = toModel(rates);
  const modelled = hasCostModel(model);
  const planName = (id: string | null) => data.plans.find((plan) => plan.id === id)?.name ?? "No package";
  const table = sortRows(profitabilityRows(data.restaurants, model, data.range.elapsedDays), sort.key, sort.direction);
  const flagged = table.filter((row) => row.level === "watch" || row.level === "warning" || row.level === "over");
  const spikes = table.filter((row) => row.usageSpike);
  const { orderMoney, growth } = data;
  const assignedListCents = data.plans.reduce(
    (sum, plan) => sum + (data.packages[plan.id] ?? 0) * exGstCents(plan.monthlyCents),
    0,
  );
  const storedRecords = data.subscriptions.filter((row) => row.records > 0);
  const exportCsv = () => {
    const csv = profitabilityCsv(table, planName);
    downloadCsv(`3onshift-profitability-${data.range.fromDate}-to-${data.range.toDate}.csv`, toCsv(csv.headers, csv.rows));
  };
  const moneyCard = (label: string, value: MoneyCount, sub: string) => (
    <Kpi label={label} value={formatAud(value.cents)} sub={`${plural(value.count, "order")} · ${sub}`} />
  );

  return (
    <div className="space-y-6">
      <Warnings items={data.warnings} />

      <Panel
        title="3onShift subscription revenue"
        note="Package billing is handled outside 3onShift, so payments received for packages are not recorded here."
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi label="Revenue received" value="Not recorded" sub="No external billing data is stored on the platform" />
          <Kpi label="Paying restaurants" value="Not recorded" sub="An assigned package does not show whether it has been paid for" />
          <Kpi
            label="Restaurants with a package"
            value={`${growth.restaurants - (data.packages["none"] ?? 0)} of ${growth.restaurants}`}
            sub={data.plans.map((plan) => `${data.packages[plan.id] ?? 0} ${plan.name}`).join(" · ") || "Package list could not be loaded"}
          />
          <Kpi
            label="List value of assigned packages"
            value={`${formatAud(assignedListCents)} / month`}
            sub="List prices excluding GST. Not revenue: discounts, unpaid and free accounts are not known"
          />
        </div>
        <div className="mt-5">
          <h3 className="text-sm font-semibold">Stored Stripe subscription records</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Left over from in-app billing, which is retired. Live and test records are never added together.
          </p>
          {storedRecords.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No subscription records are stored.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr className={headRow}>
                    <th scope="col" className={`${th} text-left`}>Mode</th>
                    {["Active", "Trial", "Overdue", "Cancelled", "New in period", "Cancelled in period", "Churn", "Active at list price excl. GST"].map(
                      (label) => (
                        <th key={label} scope="col" className={`${th} text-right`}>{label}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {storedRecords.map((row) => (
                    <tr key={row.environment}>
                      <th scope="row" className={`${td} text-left`}>
                        <Pill tone={row.environment === "live" ? "good" : "warn"}>{row.environment === "live" ? "Live" : "Test"}</Pill>
                      </th>
                      {[row.activePaying, row.trialing, row.pastDue, row.cancelled, row.newInPeriod, row.churnedInPeriod].map((value, index) => (
                        <td key={index} className={`${td} text-right tabular-nums`}>{value}</td>
                      ))}
                      <td className={`${td} text-right tabular-nums`}>{pct(row.churnRate)}</td>
                      <td className={`${td} text-right tabular-nums`}>
                        {formatAud(row.mrrListExGstCents)} / month
                        {row.environment !== "live" && <span className="block text-xs text-muted-foreground">Test money, not revenue</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Panel>

      <Panel title="Growth" note="Restaurants created on the platform.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi
            label="Added in this period"
            value={String(growth.added)}
            change={changePercent(growth.added, growth.addedPrevious)}
            sub={`${growth.addedPrevious} in the period before`}
          />
          <Kpi label="Restaurants" value={String(growth.restaurants)} sub={`${growth.live} marked live`} />
          <Kpi label="Without a package" value={String(data.packages["none"] ?? 0)} sub="Existing restaurants keep working until one is assigned" />
        </div>
      </Panel>

      <Panel
        title="Restaurant order sales"
        note="Money owed to restaurants by their customers. It is not 3onShift revenue. Orders store no currency; amounts are shown in AUD, the currency payment links charge."
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/platform/finance">Stripe payouts</Link>
          </Button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {moneyCard("Orders placed", orderMoney.placed, "every order, cancelled included")}
          {moneyCard("Paid online", orderMoney.paidOnline, "payment confirmed by Stripe")}
          {moneyCard("Not paid online", orderMoney.pending, "unpaid or link sent; may be paid in person")}
          {moneyCard("Cancelled", orderMoney.cancelled, "not refunded online")}
          {moneyCard("Refunded", orderMoney.refunded, "refund recorded from Stripe")}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Not cancelled or refunded: {formatAud(orderMoney.pickup.cents)} pickup ({orderMoney.pickup.count}) ·{" "}
          {formatAud(orderMoney.delivery.cents)} delivery ({orderMoney.delivery.count}).
        </p>
      </Panel>

      <Panel
        title="Cost model (optional)"
        note="Provider costs are not stored on the platform. Enter your own rates to model cost and margin; leave a box empty to leave that cost out. Rates stay in this browser."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {RATES.map((rate) => (
            <div key={rate.key}>
              <Label htmlFor={`rate-${rate.key}`}>{rate.label}</Label>
              <Input
                id={`rate-${rate.key}`}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="Not set"
                value={rates[rate.key]}
                onChange={(event) => changeRate(rate.key, event.target.value)}
                className="mt-1.5"
              />
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {modelled
            ? "Cost and margin below are modelled from the rates entered, not from provider invoices."
            : "No rates entered, so cost, margin and warnings show as not known."}
        </p>
      </Panel>

      {(flagged.length > 0 || spikes.length > 0) && (
        <Panel title="Usage warnings" note="Warnings start when modelled cost reaches 50%, 75% and 100% of the package list price for the period.">
          <ul className="divide-y text-sm">
            {flagged.map((row) => (
              <li key={`level-${row.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                <span className="min-w-0 break-words">
                  {row.name}: modelled cost is {pct(row.costShare)} of its package list price
                </span>
                <Pill tone={levelTone[row.level]}>{USAGE_LEVEL_LABELS[row.level]}</Pill>
              </li>
            ))}
            {spikes.map((row) => (
              <li key={`spike-${row.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                <span className="min-w-0 break-words">
                  {row.name}: {row.aiMinutes} AI minutes, up from {row.previousAiMinutes} in the period before
                </span>
                <Pill tone="warn">Usage spike</Pill>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel
        title="Profitability by restaurant"
        note="List price is the package price excluding GST for the length of this period. It is not confirmed revenue. Select a heading to sort."
        action={
          <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
            <Download /> Export CSV
          </Button>
        }
      >
        <div className="overflow-x-auto">
          <table className={`${tableClass} min-w-[1080px]`}>
            <thead>
              <tr className={headRow}>
                <SortHead column="name" label="Restaurant" sort={sort} onSort={setSort} align="left" />
                <SortHead column="package" label="Package" sort={sort} onSort={setSort} align="left" />
                <SortHead column="listExGstCents" label="List price" sort={sort} onSort={setSort} />
                <SortHead column="aiMinutes" label="AI min" sort={sort} onSort={setSort} />
                <SortHead column="textsSent" label="Texts" sort={sort} onSort={setSort} />
                <SortHead column="orders" label="Orders" sort={sort} onSort={setSort} />
                <SortHead column="paidOnlineCents" label="Paid online" sort={sort} onSort={setSort} />
                <SortHead column="costCents" label="Modelled cost" sort={sort} onSort={setSort} />
                <SortHead column="marginCents" label="Modelled margin" sort={sort} onSort={setSort} />
                <SortHead column="costShare" label="Cost share" sort={sort} onSort={setSort} />
              </tr>
            </thead>
            <tbody className="divide-y">
              {table.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className={`${td} max-w-[16rem] text-left font-medium`}>
                    <Link
                      to="/platform/restaurants/$restaurantId"
                      params={{ restaurantId: row.id }}
                      className="block truncate underline-offset-2 hover:underline"
                    >
                      {row.name}
                    </Link>
                    <span className="mt-0.5 flex flex-wrap gap-1">
                      {!row.hasNumber && <Pill tone="plain">No AI number</Pill>}
                      {row.usageSpike && <Pill tone="warn">Usage spike</Pill>}
                    </span>
                  </th>
                  <td className={`${td} text-left`}>{planName(row.package)}</td>
                  <td className={`${td} text-right tabular-nums`}>{money(row.listExGstCents, "No package")}</td>
                  <td className={`${td} text-right tabular-nums`}>{row.aiMinutes}</td>
                  <td className={`${td} text-right tabular-nums`}>{row.textsSent}</td>
                  <td className={`${td} text-right tabular-nums`}>{row.orders}</td>
                  <td className={`${td} text-right tabular-nums`}>{formatAud(row.paidOnlineCents)}</td>
                  <td className={`${td} text-right tabular-nums`}>{money(row.costCents)}</td>
                  <td className={`${td} text-right tabular-nums ${row.marginCents !== null && row.marginCents < 0 ? "font-semibold text-destructive" : ""}`}>
                    {money(row.marginCents)}
                  </td>
                  <td className={`${td} text-right`}>
                    {row.costShare === null ? (
                      <span className="text-muted-foreground">Not known</span>
                    ) : (
                      <Pill tone={levelTone[row.level]}>{pct(row.costShare)}</Pill>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
