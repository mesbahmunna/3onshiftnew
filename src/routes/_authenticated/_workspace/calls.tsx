import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, MessageSquareText, PhoneCall } from "lucide-react";
import { PageHeading } from "@/components/app-shell";
import { CallRecordingPlayer, SyncCallLogsButton } from "@/components/call-recording-player";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { needsCallLogSync } from "@/lib/call-recording-rules";
import { getCallLogSyncStatus } from "@/lib/call-recordings.functions";
import { orderSourceLabel } from "@/lib/order-source";
import { getCalls } from "@/lib/service.functions";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/_workspace/calls")({
  head: () => ({
    meta: [
      { title: "Restaurant call history | 3onShift" },
      {
        name: "description",
        content: "Review AI receptionist calls, outcomes, summaries and any handover errors.",
      },
      { property: "og:title", content: "Restaurant call history | 3onShift" },
      { property: "og:description", content: "See what happened on every AI receptionist call." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CallsPage,
});

function CallsPage() {
  const { restaurant, role } = useRestaurant();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["calls", restaurant!.id],
    queryFn: () => getCalls({ data: { restaurantId: restaurant!.id } }),
  });
  const syncStatus = useQuery({
    queryKey: ["call-sync-status", restaurant!.id],
    queryFn: () => getCallLogSyncStatus({ data: { restaurantId: restaurant!.id } }),
  });
  const canSyncLogs = syncStatus.data?.enabled ?? false;

  return (
    <>
      <PageHeading
        eyebrow="Accountability"
        title="Call & chat history"
        description="Review call outcomes, conversation summaries, recordings, transcripts and anything that needs staff follow-up."
      />
      {query.isLoading ? (
        <LoaderCircle className="mx-auto my-20 animate-spin text-primary" />
      ) : query.data?.length ? (
        <div className="space-y-3">
          {query.data.map((call) => {
            const isOpen = expandedId === call.id;
            const channelLabel = orderSourceLabel("ai", call);
            return (
              <article key={call.id} className="rounded-2xl border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-sans text-sm font-semibold">
                        {call.customer_phone || "Website / unknown caller"}
                      </p>
                      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                        {channelLabel}
                      </span>
                      {call.orders?.map((order) => (
                        <span
                          key={order.id}
                          className="rounded-full border px-2.5 py-0.5 text-xs font-medium text-foreground"
                        >
                          Order {order.order_number}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDateTime(call.started_at, restaurant!.timezone)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canSyncLogs && (needsCallLogSync(call) || call.purpose === "ghl_web_chat") && (
                      <SyncCallLogsButton
                        callId={call.id}
                        restaurantId={restaurant!.id}
                        purpose={call.purpose}
                        label={
                          call.purpose === "ghl_web_chat" && call.transcript
                            ? "Refresh chat"
                            : undefined
                        }
                      />
                    )}
                    {call.transcript && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setExpandedId(isOpen ? null : call.id)}
                      >
                        <MessageSquareText className="size-3.5" />
                        {isOpen ? "Hide transcript" : "View transcript"}
                      </Button>
                    )}
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold capitalize">
                      {call.outcome.replaceAll("_", " ")}
                    </span>
                  </div>
                </div>
                {call.summary && (
                  <p className="mt-4 text-sm leading-6 text-muted-foreground">{call.summary}</p>
                )}
                {call.error_message && (
                  <p className="mt-3 text-sm text-destructive">{call.error_message}</p>
                )}
                {call.call_recordings.map((recording) => (
                  <CallRecordingPlayer
                    key={recording.id}
                    recording={recording}
                    restaurantId={restaurant!.id}
                    timezone={restaurant!.timezone}
                    canDelete={role === "owner"}
                  />
                ))}
                {isOpen && call.transcript && (
                  <pre className="mt-4 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl border bg-muted/20 p-4 font-sans text-xs leading-6">
                    {call.transcript}
                  </pre>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed bg-card px-6 py-20 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
            <PhoneCall />
          </span>
          <h2 className="mt-5 text-2xl font-semibold">No calls yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
            Completed phone calls and web chat logs will appear here.
          </p>
        </div>
      )}
    </>
  );
}
