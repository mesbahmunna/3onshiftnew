import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/admin-overview";
import { CHANNEL_LABELS, EVIDENCE_FRESH_DAYS, SERVICE_STATUS_LABELS, type ServiceStatus } from "@/lib/admin-reporting";
import type { getHealthReport } from "@/lib/admin-reporting.functions";
import { formatDateTime } from "@/lib/format";
import { Kpi, Panel, Pill, Warnings, headRow, pct, tableClass, td, th } from "./shared";

export type HealthReport = Awaited<ReturnType<typeof getHealthReport>>;

const statusTone: Record<ServiceStatus, "good" | "warn" | "bad" | "strong" | "plain"> = {
  verified_recent: "good",
  verified_stale: "warn",
  configured_unverified: "plain",
  last_attempt_failed: "strong",
  not_configured: "bad",
  unknown: "plain",
};

export function HealthTab({ data, timeZone }: { data: HealthReport; timeZone: string }) {
  const { last24h, last7d, recentErrors } = data.ai;
  const when = (value: string | null) => (value ? formatDateTime(value, timeZone) : "None recorded");
  return (
    <div className="space-y-6">
      <Warnings items={data.warnings} />

      <Panel
        title="Service health"
        note={`Real records only, up to now. "Verified" always means a recorded success within ${EVIDENCE_FRESH_DAYS} days; keys being in place only ever counts as configured.`}
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/platform/settings">
              Settings <ArrowRight />
            </Link>
          </Button>
        }
      >
        <div className="overflow-x-auto">
          <table className={`${tableClass} min-w-[760px]`}>
            <thead>
              <tr className={headRow}>
                {["Service", "Status", "Last success", "Last failure", "What this is based on"].map((label) => (
                  <th key={label} scope="col" className={`${th} text-left`}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y align-top">
              {data.services.map((service) => (
                <tr key={service.key}>
                  <th scope="row" className={`${td} whitespace-nowrap text-left font-medium`}>{service.label}</th>
                  <td className={td}>
                    <Pill tone={statusTone[service.status]}>{SERVICE_STATUS_LABELS[service.status]}</Pill>
                    <span className="mt-1 block text-xs text-muted-foreground">{service.configuredNote}</span>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{when(service.lastSuccessAt)}</td>
                  <td className={`${td} whitespace-nowrap`}>{when(service.lastFailureAt)}</td>
                  <td className={`${td} min-w-[14rem] text-xs text-muted-foreground`}>{service.basis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="AI conversations" note="Real phone, website talk and website chat conversations. Practice calls are left out.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi
            label="Errors, last 24 hours"
            value={`${last24h.withError} of ${last24h.attempts}`}
            sub={`${pct(last24h.errorRate)} of finished conversations`}
          />
          <Kpi label="Errors, last 7 days" value={`${last7d.withError} of ${last7d.attempts}`} sub={`${pct(last7d.errorRate)} of finished conversations`} />
          <Kpi label="Answered, last 7 days" value={pct(last7d.successRate)} sub={`${last7d.answered} answered · ${last7d.missed} missed · ${last7d.failed} failed`} />
          <Kpi
            label="Average answered length"
            value={last7d.avgAnsweredSeconds === null ? "No answered calls" : formatDuration(last7d.avgAnsweredSeconds)}
            sub="Last 7 days"
          />
          <Kpi label="Never closed" value={String(last7d.unresolved)} sub="Still marked in progress over 2 hours after starting, last 7 days" />
          <Kpi label="Open right now" value={String(last7d.inProgress)} sub="Started within the last 2 hours and not yet ended" />
          <Kpi label="Missing talk time" value={String(last7d.usageMissing)} sub="Finished voice conversations with no AI seconds saved, last 7 days" />
          <Kpi label="AI minutes, last 7 days" value={String(Math.round(last7d.usageSeconds / 60))} sub="From talk time saved on each conversation" />
        </div>
      </Panel>

      <Panel
        title="Latest conversation errors"
        note="The 10 most recent real conversations from the last 7 days saved as failed or with an error."
        action={
          <Link to="/platform/activity" search={{ source: "real" }} className="text-xs font-medium text-primary underline">
            Live Activity
          </Link>
        }
      >
        {recentErrors.length === 0 ? (
          <p className="text-sm text-muted-foreground">No conversation errors in the last 7 days.</p>
        ) : (
          <ul className="divide-y text-sm">
            {recentErrors.map((error) => (
              <li key={error.id} className="py-3">
                <p className="font-medium">
                  {error.restaurantName} · {CHANNEL_LABELS[error.channel]} · {when(error.startedAt)}
                </p>
                <p className="mt-1 break-words text-xs text-muted-foreground">{error.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
