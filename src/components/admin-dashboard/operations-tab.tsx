import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { changePercent, formatDuration } from "@/lib/admin-overview";
import {
  type AlertSeverity,
  type CallCounts,
  CHANNELS,
  CHANNEL_LABELS,
  type DashboardAlert,
  ORIGIN_LABELS,
  PLATFORM_REPORT_NOTE,
  RECORD_ORIGINS,
  type RecordOrigin,
  SEVERITY_LABELS,
  rate,
  sortRows,
} from "@/lib/admin-reporting";
import type { getOperationsReport } from "@/lib/admin-reporting.functions";
import { formatDateTime } from "@/lib/format";
import { Kpi, Panel, Pill, type Sort, SortHead, Warnings, headRow, hourLabel, pct, plural, shortDay, tableClass, td, th } from "./shared";

export type OperationsReport = Awaited<ReturnType<typeof getOperationsReport>>;
type RestaurantRow = OperationsReport["restaurants"][number];
type Metric = "attempts" | "answered" | "notAnswered" | "orders" | "reservations" | "aiMinutes";
type SortKey = Metric | "name" | "previousAiMinutes" | "lastActivityAt";

const dayChart = {
  calls: { label: "Conversations", color: "var(--chart-1)" },
  orders: { label: "Orders", color: "var(--chart-2)" },
  reservations: { label: "Reservations", color: "var(--chart-3)" },
} satisfies ChartConfig;
const hourChart = { calls: { label: "Conversations", color: "var(--chart-1)" } } satisfies ChartConfig;
const severityTone: Record<AlertSeverity, "strong" | "bad" | "warn" | "plain"> = {
  critical: "strong",
  high: "bad",
  medium: "warn",
  low: "plain",
};

const METRICS: Record<Metric, { title: string; meaning: string; activity: "calls" | "orders" | "reservations" }> = {
  attempts: {
    title: "Conversation attempts",
    meaning: "Every phone call, website talk and website chat that was started, whatever became of it.",
    activity: "calls",
  },
  answered: {
    title: "Answered",
    meaning: "Conversations saved with the outcome Completed. A conversation still open is not counted as answered.",
    activity: "calls",
  },
  notAnswered: {
    title: "Missed or failed",
    meaning: "Conversations saved with the outcome Missed or Failed. Callers who hang up early are not recorded separately.",
    activity: "calls",
  },
  orders: { title: "Orders", meaning: "Orders created in the period, cancelled ones included.", activity: "orders" },
  reservations: {
    title: "Reservations",
    meaning: "Reservations created in the period, whatever date they are for.",
    activity: "reservations",
  },
  aiMinutes: {
    title: "AI minutes",
    meaning: "Talk time saved on each conversation. Chats have no talk time.",
    activity: "calls",
  },
};

function AlertAction({ alert }: { alert: DashboardAlert }) {
  if (alert.link === "restaurant" && alert.restaurantId) {
    return (
      <Link to="/platform/restaurants/$restaurantId" params={{ restaurantId: alert.restaurantId }}>
        Open
      </Link>
    );
  }
  if (alert.link === "phone") return <Link to="/platform/phone">Review</Link>;
  if (alert.link === "finance") return <Link to="/platform/finance">Review</Link>;
  const tab = alert.link === "activity_orders" ? "orders" : alert.link === "activity_callbacks" ? "callbacks" : undefined;
  return (
    <Link
      to="/platform/activity"
      search={{ ...(tab ? { tab } : {}), source: "real", ...(alert.restaurantId ? { restaurant: alert.restaurantId } : {}) }}
    >
      View
    </Link>
  );
}

export function OperationsTab({ data, timeZone }: { data: OperationsReport; timeZone: string }) {
  const [metric, setMetric] = useState<Metric | null>(null);
  const [sort, setSort] = useState<Sort<SortKey>>({ key: "attempts", direction: "desc" });
  const { calls, previous, orders, reservations, platform } = data;
  const conversations = data.conversion.reduce((sum, row) => sum + row.conversations, 0);
  const converted = data.conversion.reduce((sum, row) => sum + row.converted, 0);
  const aiMinutes = Math.round(calls.usageSeconds / 60);
  const hasDays = data.days.some((day) => day.calls + day.orders + day.reservations > 0);
  const hasHours = data.hours.some((hour) => hour.calls > 0);
  const maxFunnel = Math.max(1, ...data.funnel.map((step) => step.count));
  const rows = sortRows(data.restaurants, sort.key, sort.direction);
  const channelRows = CHANNELS.map((channel) => ({ channel, counts: calls.byChannel[channel] })).filter(
    (row) => row.counts.attempts > 0,
  );

  return (
    <div className="space-y-6">
      <Warnings items={data.warnings} />

      <Panel
        title="Live alerts"
        note="Current state of real records, checked on every refresh. These do not follow the date, time zone, Live/Test or restaurant filters."
      >
        {data.alerts.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CheckCircle2 className="size-4 text-primary" /> Nothing needs attention right now.
          </p>
        ) : (
          <ul className="divide-y text-sm">
            {data.alerts.map((alert) => (
              <li key={alert.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <Pill tone={severityTone[alert.severity]}>{SEVERITY_LABELS[alert.severity]}</Pill>
                    {alert.isTest && <Pill tone="plain">Test</Pill>}
                    <span className="min-w-0 break-words font-medium">{alert.text}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Based on: {alert.evidence}</p>
                </div>
                <Button asChild variant="outline" size="sm" className="shrink-0">
                  <AlertAction alert={alert} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5">
        <Kpi
          label="Conversation attempts"
          value={String(calls.attempts)}
          change={changePercent(calls.attempts, previous.attempts)}
          sub={`${calls.inProgress} open now · ${calls.unresolved} never closed`}
          onOpen={() => setMetric("attempts")}
        />
        <Kpi
          label="Answered"
          value={String(calls.answered)}
          change={changePercent(calls.answered, previous.answered)}
          sub={`${pct(calls.successRate)} of finished conversations`}
          onOpen={() => setMetric("answered")}
        />
        <Kpi
          label="Missed or failed"
          value={String(calls.missed + calls.failed)}
          sub={`${calls.missed} missed · ${calls.failed} failed · ${calls.transferred} passed to staff`}
          onOpen={() => setMetric("notAnswered")}
        />
        <Kpi
          label="Orders"
          value={String(orders.total)}
          change={changePercent(orders.total, previous.orders)}
          sub={`${orders.waiting} waiting to be accepted · ${orders.cancelled} cancelled`}
          onOpen={() => setMetric("orders")}
        />
        <Kpi
          label="Reservations"
          value={String(reservations.total)}
          change={changePercent(reservations.total, previous.reservations)}
          sub={`${reservations.pending} awaiting approval · ${reservations.cancelled} cancelled or declined`}
          onOpen={() => setMetric("reservations")}
        />
        <Kpi
          label="Led to an order or booking"
          value={pct(rate(converted, conversations))}
          sub={`${converted} of ${conversations} finished conversations have a linked order or reservation`}
        />
        <Kpi
          label="AI minutes"
          value={String(aiMinutes)}
          change={changePercent(calls.usageSeconds, previous.usageSeconds)}
          sub={
            calls.usageMissing > 0
              ? `${plural(calls.usageMissing, "finished voice conversation")} with no talk time saved`
              : "From talk time saved on each conversation"
          }
          onOpen={() => setMetric("aiMinutes")}
        />
        <Kpi
          label="Average answered length"
          value={calls.avgAnsweredSeconds === null ? "No answered calls" : formatDuration(calls.avgAnsweredSeconds)}
          change={
            calls.avgAnsweredSeconds !== null && previous.avgAnsweredSeconds !== null
              ? changePercent(calls.avgAnsweredSeconds, previous.avgAnsweredSeconds)
              : null
          }
          sub="Answered conversations only"
        />
        <Kpi
          label="Conversations with an error"
          value={String(calls.withError)}
          change={changePercent(calls.withError, previous.withError)}
          sub={`${pct(calls.errorRate)} of finished conversations`}
        />
        <Kpi
          label="Restaurants"
          value={`${platform.live} live of ${platform.restaurants}`}
          sub={`${platform.withNumber} with AI number · ${platform.paused} paused${data.users === null ? "" : ` · ${data.users} users`}`}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Outcomes by channel" note="One row per place a conversation happened. Abandoned calls are not recorded.">
          {channelRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No conversations in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr className={headRow}>
                    <th scope="col" className={`${th} text-left`}>Channel</th>
                    {["Attempts", "Answered", "To staff", "Missed", "Failed", "Open", "Never closed"].map((label) => (
                      <th key={label} scope="col" className={`${th} text-right`}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[...channelRows.map((row) => ({ label: CHANNEL_LABELS[row.channel], counts: row.counts })), { label: "All channels", counts: calls as CallCounts }].map(
                    ({ label, counts }) => (
                      <tr key={label} className={label === "All channels" ? "font-semibold" : undefined}>
                        <th scope="row" className={`${td} text-left font-medium`}>{label}</th>
                        {[counts.attempts, counts.answered, counts.transferred, counts.missed, counts.failed, counts.inProgress, counts.unresolved].map(
                          (value, index) => (
                            <td key={index} className={`${td} text-right tabular-nums`}>{value}</td>
                          ),
                        )}
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel
          title="Conversations that led to an order or booking"
          note="Counted only where the order or reservation is linked to the conversation. Unlinked records are never credited to a channel."
        >
          {data.conversion.length === 0 ? (
            <p className="text-sm text-muted-foreground">No finished conversations in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr className={headRow}>
                    <th scope="col" className={`${th} text-left`}>Channel</th>
                    {["Finished", "With order", "With reservation", "Share"].map((label) => (
                      <th key={label} scope="col" className={`${th} text-right`}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.conversion.map((row) => (
                    <tr key={row.channel}>
                      <th scope="row" className={`${td} text-left font-medium`}>{CHANNEL_LABELS[row.channel]}</th>
                      <td className={`${td} text-right tabular-nums`}>{row.conversations}</td>
                      <td className={`${td} text-right tabular-nums`}>{row.toOrder}</td>
                      <td className={`${td} text-right tabular-nums`}>{row.toReservation}</td>
                      <td className={`${td} text-right tabular-nums`}>{pct(row.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <OriginPanel title="Where orders came from" total={orders.total} byOrigin={orders.byOrigin} extra={`${orders.pickup} pickup · ${orders.delivery} delivery`} />
        <OriginPanel title="Where reservations came from" total={reservations.total} byOrigin={reservations.byOrigin} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Activity per day" note={`Days in ${timeZone.replace("_", " ")} time.`}>
          {hasDays ? (
            <ChartContainer config={dayChart} className="h-64 w-full">
              <BarChart data={data.days} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="calls" fill="var(--color-calls)" radius={3} isAnimationActive={false} />
                <Bar dataKey="orders" fill="var(--color-orders)" radius={3} isAnimationActive={false} />
                <Bar dataKey="reservations" fill="var(--color-reservations)" radius={3} isAnimationActive={false} />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">No activity in this period.</p>
          )}
        </Panel>
        <Panel title="Busiest hours" note={`Conversations by the hour they started, ${timeZone.replace("_", " ")} time.`}>
          {hasHours ? (
            <ChartContainer config={hourChart} className="h-64 w-full">
              <BarChart data={data.hours} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="hour" tickFormatter={hourLabel} interval={2} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} />
                <ChartTooltip
                  content={<ChartTooltipContent labelFormatter={(_, items) => hourLabel(Number(items[0]?.payload?.hour ?? 0))} />}
                />
                <Bar dataKey="calls" fill="var(--color-calls)" radius={3} isAnimationActive={false} />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-sm text-muted-foreground">No conversations in this period.</p>
          )}
        </Panel>
      </div>

      <Panel title="By restaurant" note="Select a column heading to sort. Usage spike: AI minutes at least doubled and grew by 10 or more against the period before.">
        <div className="overflow-x-auto">
          <table className={`${tableClass} min-w-[900px]`}>
            <thead>
              <tr className={headRow}>
                <SortHead column="name" label="Restaurant" sort={sort} onSort={setSort} align="left" />
                <SortHead column="attempts" label="Attempts" sort={sort} onSort={setSort} />
                <SortHead column="answered" label="Answered" sort={sort} onSort={setSort} />
                <SortHead column="notAnswered" label="Missed / failed" sort={sort} onSort={setSort} />
                <SortHead column="orders" label="Orders" sort={sort} onSort={setSort} />
                <SortHead column="reservations" label="Reservations" sort={sort} onSort={setSort} />
                <SortHead column="aiMinutes" label="AI min" sort={sort} onSort={setSort} />
                <SortHead column="previousAiMinutes" label="Before" sort={sort} onSort={setSort} />
                <SortHead column="lastActivityAt" label="Last real activity" sort={sort} onSort={setSort} />
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className={`${td} max-w-[16rem] text-left font-medium`}>
                    <RestaurantLink row={row} />
                    <span className="mt-0.5 flex flex-wrap gap-1">
                      {!row.hasNumber && <Pill tone="plain">No AI number</Pill>}
                      {row.aiPaused && <Pill tone="warn">Paused</Pill>}
                      {row.usageSpike && <Pill tone="warn">Usage spike</Pill>}
                    </span>
                  </th>
                  {[row.attempts, row.answered, row.notAnswered, row.orders, row.reservations, row.aiMinutes, row.previousAiMinutes].map(
                    (value, index) => (
                      <td key={index} className={`${td} text-right tabular-nums`}>{value}</td>
                    ),
                  )}
                  <td className={`${td} whitespace-nowrap text-right text-muted-foreground`}>
                    {row.lastActivityAt ? formatDateTime(row.lastActivityAt, timeZone) : "None recorded"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Setup progress" note={`${PLATFORM_REPORT_NOTE} How many restaurants have reached each step.`} className="xl:col-span-2">
          <ol className="space-y-2.5">
            {data.funnel.map((step) => (
              <li key={step.label} className="grid grid-cols-[8.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                <span className="truncate">{step.label}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(step.count / maxFunnel) * 100}%` }} />
                </span>
                <span className="text-right font-semibold tabular-nums">{step.count}</span>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="Gone silent" note="Took real calls before, none in the last 7 days.">
          {data.silent.length === 0 ? (
            <p className="text-sm text-muted-foreground">No restaurant has stopped receiving calls.</p>
          ) : (
            <ul className="divide-y text-sm">
              {data.silent.map((row) => (
                <li key={row.id} className="py-2.5">
                  <RestaurantLink row={row} />
                  <p className="text-xs text-muted-foreground">Last real call {formatDateTime(row.lastCallAt, timeZone)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <RecentList
          title="Recent conversations"
          tab="calls"
          empty="No conversations in this period."
          rows={data.recent.calls.map((row) => ({
            id: row.id,
            title: row.restaurantName,
            detail: `${CHANNEL_LABELS[row.channel]} · ${formatDateTime(row.startedAt, timeZone)}`,
            badge: row.outcome.replace("_", " "),
            isTest: row.isTest,
          }))}
        />
        <RecentList
          title="Recent orders"
          tab="orders"
          empty="No orders in this period."
          rows={data.recent.orders.map((row) => ({
            id: row.id,
            title: row.restaurantName,
            detail: `${row.orderType} · payment ${row.paymentStatus.replace("_", " ")} · ${formatDateTime(row.createdAt, timeZone)}`,
            badge: row.status,
            isTest: row.isTest,
          }))}
        />
        <RecentList
          title="Recent reservations"
          tab="reservations"
          empty="No reservations in this period."
          rows={data.recent.reservations.map((row) => ({
            id: row.id,
            title: row.restaurantName,
            detail: `Made ${formatDateTime(row.createdAt, timeZone)}`,
            badge: row.status,
            isTest: row.isTest,
          }))}
        />
      </div>

      <Sheet open={metric !== null} onOpenChange={(open) => !open && setMetric(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {metric && <Drilldown metric={metric} data={data} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function RestaurantLink({ row }: { row: { id: string; name: string } }) {
  return (
    <Link
      to="/platform/restaurants/$restaurantId"
      params={{ restaurantId: row.id }}
      className="block truncate font-medium underline-offset-2 hover:underline"
    >
      {row.name}
    </Link>
  );
}

function OriginPanel({
  title,
  total,
  byOrigin,
  extra,
}: {
  title: string;
  total: number;
  byOrigin: Record<RecordOrigin, number>;
  extra?: string;
}) {
  return (
    <Panel title={title} note={`From the linked conversation, or a staff entry.${extra ? ` ${extra}.` : ""}`}>
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">None in this period.</p>
      ) : (
        <ul className="space-y-2.5">
          {RECORD_ORIGINS.map((origin) => (
            <li key={origin} className="grid grid-cols-[10.5rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
              <span className="truncate">{ORIGIN_LABELS[origin]}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${(byOrigin[origin] / total) * 100}%` }} />
              </span>
              <span className="text-right font-semibold tabular-nums">{byOrigin[origin]}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function RecentList({
  title,
  tab,
  empty,
  rows,
}: {
  title: string;
  tab: "calls" | "orders" | "reservations";
  empty: string;
  rows: { id: string; title: string; detail: string; badge: string; isTest: boolean }[];
}) {
  return (
    <Panel
      title={title}
      action={
        <Link to="/platform/activity" search={tab === "calls" ? {} : { tab }} className="text-xs font-medium text-primary underline">
          View all
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y text-sm">
          {rows.map((row) => (
            <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-medium">{row.title}</p>
                <p className="text-xs text-muted-foreground">{row.detail}</p>
              </div>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <Pill tone="plain">{row.badge}</Pill>
                {row.isTest && <Pill tone="warn">Test</Pill>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Drilldown({ metric, data }: { metric: Metric; data: OperationsReport }) {
  const info = METRICS[metric];
  const rows = sortRows(data.restaurants, metric, "desc").filter((row: RestaurantRow) => row[metric] > 0);
  const { mode, restaurantId } = data.filters;
  const channelValue = (counts: CallCounts) =>
    metric === "attempts" ? counts.attempts : metric === "answered" ? counts.answered : counts.missed + counts.failed;
  const showChannels = metric === "attempts" || metric === "answered" || metric === "notAnswered";
  return (
    <>
      <SheetHeader>
        <SheetTitle>{info.title}</SheetTitle>
        <SheetDescription>{info.meaning}</SheetDescription>
      </SheetHeader>
      <div className="space-y-6 px-4 pb-6">
        {showChannels && (
          <div>
            <h3 className="text-sm font-semibold">By channel</h3>
            <ul className="mt-2 divide-y text-sm">
              {CHANNELS.filter((channel) => data.calls.byChannel[channel].attempts > 0).map((channel) => (
                <li key={channel} className="flex justify-between gap-3 py-2">
                  <span>{CHANNEL_LABELS[channel]}</span>
                  <span className="font-semibold tabular-nums">{channelValue(data.calls.byChannel[channel])}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <h3 className="text-sm font-semibold">By restaurant</h3>
          {rows.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Nothing recorded in this period.</p>
          ) : (
            <ul className="mt-2 divide-y text-sm">
              {rows.map((row) => (
                <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2">
                  <RestaurantLink row={row} />
                  <span className="font-semibold tabular-nums">{row[metric]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <Button asChild variant="outline" size="sm">
            <Link
              to="/platform/activity"
              search={{
                ...(info.activity === "calls" ? {} : { tab: info.activity }),
                ...(mode === "all" ? {} : { source: mode === "live" ? ("real" as const) : ("test" as const) }),
                from: data.range.fromDate,
                to: data.range.toDate,
                ...(restaurantId ? { restaurant: restaurantId } : {}),
              }}
            >
              Open these records in Live Activity
            </Link>
          </Button>
          {data.filters.timeZone !== "Australia/Sydney" && (
            <p className="mt-2 text-xs text-muted-foreground">
              Live Activity lists days in Sydney time, so records near midnight can differ.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
