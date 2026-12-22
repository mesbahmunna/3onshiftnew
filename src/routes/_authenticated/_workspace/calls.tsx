import { Fragment, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, MessageSquareText, PhoneCall } from "lucide-react";
import { PageHeading } from "@/components/app-shell";
import {
  CallRecordingPlayer,
  OrderCallRecordingButton,
  SyncCallLogsButton,
} from "@/components/call-recording-player";
import { useRestaurant } from "@/components/restaurant-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatRecordingLength, needsCallLogSync } from "@/lib/call-recording-rules";
import { getCallLogSyncStatus } from "@/lib/call-recordings.functions";
import { formatDateTime } from "@/lib/format";
import { orderSourceLabel } from "@/lib/order-source";
import { getCalls } from "@/lib/service.functions";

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
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [inlineAudio, setInlineAudio] = useState<{ callId: string; url: string } | null>(null);

  const query = useQuery({
    queryKey: ["calls", restaurant!.id],
    queryFn: () => getCalls({ data: { restaurantId: restaurant!.id } }),
  });
  const syncStatus = useQuery({
    queryKey: ["call-sync-status", restaurant!.id],
    queryFn: () => getCallLogSyncStatus({ data: { restaurantId: restaurant!.id } }),
  });
  const canSyncLogs = syncStatus.data?.enabled ?? false;
  const selectedCall = query.data?.find((c) => c.id === selectedCallId) ?? null;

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
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Caller / Contact</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Summary</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.map((call) => {
                const channelLabel = orderSourceLabel("ai", call);
                const readyRecording =
                  call.call_recordings.find((r) => r.status === "ready") ?? call.call_recordings[0];
                const durationLabel = call.usage_seconds
                  ? formatRecordingLength(call.usage_seconds)
                  : null;
                const isPlayingHere = inlineAudio?.callId === call.id;

                return (
                  <Fragment key={call.id}>
                    <TableRow>
                      <TableCell className="align-top">
                        <p className="font-medium text-foreground">
                          {call.customer_phone || "Website / unknown caller"}
                        </p>
                        {call.orders?.length ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {call.orders.map((order) => (
                              <Badge key={order.id} variant="outline" className="text-[11px]">
                                Order {order.order_number}
                              </Badge>
                            ))}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="align-top">
                        <Badge variant="secondary">{channelLabel}</Badge>
                      </TableCell>
                      <TableCell className="max-w-md align-top whitespace-normal">
                        {call.summary ? (
                          <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">
                            {call.summary}
                          </p>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                        {call.error_message && (
                          <p className="mt-1 text-xs text-destructive">{call.error_message}</p>
                        )}
                      </TableCell>
                      <TableCell className="align-top text-xs text-muted-foreground">
                        <p>{formatDateTime(call.started_at, restaurant!.timezone)}</p>
                        {durationLabel && <p className="mt-0.5 text-[11px]">{durationLabel}</p>}
                      </TableCell>
                      <TableCell className="align-top">
                        <span className="inline-block rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium capitalize">
                          {call.outcome.replaceAll("_", " ")}
                        </span>
                      </TableCell>
                      <TableCell className="align-top text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {call.purpose !== "ghl_web_chat" && (
                            <OrderCallRecordingButton
                              callId={call.id}
                              restaurantId={restaurant!.id}
                              recording={readyRecording}
                              canSync={canSyncLogs}
                              isPlaying={isPlayingHere}
                              onPlay={(url) => setInlineAudio({ callId: call.id, url })}
                              onStop={() => setInlineAudio(null)}
                            />
                          )}
                          {call.purpose === "ghl_web_chat" && canSyncLogs && !call.transcript && (
                            <SyncCallLogsButton
                              callId={call.id}
                              restaurantId={restaurant!.id}
                              purpose={call.purpose}
                            />
                          )}
                          {(call.transcript || call.summary || canSyncLogs) && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedCallId(call.id)}
                            >
                              <MessageSquareText className="size-3.5" />
                              {call.purpose === "ghl_web_chat" ? "Chat log" : "Transcript"}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                    {isPlayingHere && inlineAudio && (
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableCell colSpan={6} className="py-3">
                          <audio
                            controls
                            autoPlay
                            preload="auto"
                            src={inlineAudio.url}
                            className="h-9 w-full max-w-md"
                            onError={() => setInlineAudio(null)}
                          >
                            <track kind="captions" />
                          </audio>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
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

      <Dialog
        open={Boolean(selectedCall)}
        onOpenChange={(open) => {
          if (!open) setSelectedCallId(null);
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedCall?.purpose === "ghl_web_chat"
                ? "Web chat log"
                : "Call recording & transcript"}
            </DialogTitle>
            <DialogDescription>
              {selectedCall?.customer_phone || "Website / unknown caller"} ·{" "}
              {selectedCall ? formatDateTime(selectedCall.started_at, restaurant!.timezone) : ""}
            </DialogDescription>
          </DialogHeader>
          {selectedCall && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{orderSourceLabel("ai", selectedCall)}</Badge>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium capitalize">
                    {selectedCall.outcome.replaceAll("_", " ")}
                  </span>
                </div>
                {canSyncLogs &&
                  (needsCallLogSync(selectedCall) || selectedCall.purpose === "ghl_web_chat") && (
                    <SyncCallLogsButton
                      callId={selectedCall.id}
                      restaurantId={restaurant!.id}
                      purpose={selectedCall.purpose}
                      label={
                        selectedCall.purpose === "ghl_web_chat" && selectedCall.transcript
                          ? "Refresh full chat"
                          : undefined
                      }
                    />
                  )}
              </div>
              {selectedCall.error_message && (
                <p className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                  {selectedCall.error_message}
                </p>
              )}
              {selectedCall.call_recordings.map((recording) => (
                <CallRecordingPlayer
                  key={recording.id}
                  recording={recording}
                  restaurantId={restaurant!.id}
                  timezone={restaurant!.timezone}
                  canDelete={role === "owner"}
                />
              ))}
              {selectedCall.summary && (
                <div className="rounded-xl bg-muted p-3 text-xs leading-5">
                  {selectedCall.summary}
                </div>
              )}
              <pre className="whitespace-pre-wrap rounded-xl border bg-background p-4 font-sans text-xs leading-6">
                {selectedCall.transcript || "No transcript captured yet."}
              </pre>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
