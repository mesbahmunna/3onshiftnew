import { Fragment, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock3,
  LoaderCircle,
  MessageSquare,
  MessageSquareText,
  PhoneCall,
  RotateCcw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatRecordingLength, needsCallLogSync } from "@/lib/call-recording-rules";
import { getCallLogSyncStatus } from "@/lib/call-recordings.functions";
import {
  enquiryBucket,
  enquiryChannelKey,
  enquiryChannelLabel,
  enquiryStatusLabel,
  enquiryTypeLabel,
  filterEnquiries,
  summarizeEnquiries,
  type EnquiryBucket,
  type EnquiryChannelKey,
} from "@/lib/enquiry-rules";
import { getEnquiriesWorkspace, updateEnquiryStatus } from "@/lib/enquiries.functions";
import { formatDateTime } from "@/lib/format";
import { orderSourceLabel } from "@/lib/order-source";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_workspace/enquiries")({
  head: () => ({
    meta: [
      { title: "Enquiries & chat logs | 3onShift" },
      {
        name: "description",
        content:
          "Track unsolved and solved customer enquiries, callback requests, and full chat conversations.",
      },
      { property: "og:title", content: "Enquiries & chat logs | 3onShift" },
      {
        property: "og:description",
        content: "Manage customer enquiries and inspect full AI chat and phone conversations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EnquiriesPage,
});

function EnquiriesPage() {
  const { restaurant, role } = useRestaurant();
  const queryClient = useQueryClient();
  const restaurantId = restaurant!.id;

  const [activeTab, setActiveTab] = useState<"enquiries" | "chats">("enquiries");
  const [bucketFilter, setBucketFilter] = useState<"all" | EnquiryBucket>("all");
  const [channelFilter, setChannelFilter] = useState<"all" | EnquiryChannelKey>("all");
  const [search, setSearch] = useState("");
  const [chatSearch, setChatSearch] = useState("");

  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [inlineAudio, setInlineAudio] = useState<{ callId: string; url: string } | null>(null);
  const [resolveTarget, setResolveTarget] = useState<{
    id: string;
    customerName: string;
    customerPhone: string;
    reason: string;
    existingNote: string;
  } | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");

  const workspaceQuery = useQuery({
    queryKey: ["enquiries-workspace", restaurantId],
    queryFn: () => getEnquiriesWorkspace({ data: { restaurantId } }),
  });

  const syncStatus = useQuery({
    queryKey: ["call-sync-status", restaurantId],
    queryFn: () => getCallLogSyncStatus({ data: { restaurantId } }),
  });
  const canSyncLogs = syncStatus.data?.enabled ?? false;

  const statusMutation = useMutation({
    mutationFn: (input: {
      enquiryId: string;
      target: "unsolved" | "solved";
      resolutionNote?: string;
    }) =>
      updateEnquiryStatus({
        data: {
          enquiryId: input.enquiryId,
          restaurantId,
          target: input.target,
          ...(input.resolutionNote !== undefined ? { resolutionNote: input.resolutionNote } : {}),
        },
      }),
    onSuccess: async (_data, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["enquiries-workspace", restaurantId] });
      toast.success(
        vars.target === "solved" ? "Enquiry marked as solved" : "Enquiry moved to unsolved",
      );
      setResolveTarget(null);
      setResolutionNote("");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not update enquiry status");
    },
  });

  const enrichedEnquiries = useMemo(() => {
    const raw = workspaceQuery.data?.enquiries ?? [];
    return raw.map((row) => ({
      ...row,
      channelKey: enquiryChannelKey(row.call),
      summary: row.call?.summary ?? "",
      bucket: enquiryBucket(row.status),
    }));
  }, [workspaceQuery.data?.enquiries]);

  const summary = useMemo(() => summarizeEnquiries(enrichedEnquiries), [enrichedEnquiries]);

  const filteredEnquiries = useMemo(
    () =>
      filterEnquiries(enrichedEnquiries, {
        bucket: bucketFilter,
        channel: channelFilter,
        search,
      }),
    [enrichedEnquiries, bucketFilter, channelFilter, search],
  );

  const chatConversations = useMemo(() => {
    const all = workspaceQuery.data?.conversations ?? [];
    const chats = all.filter((c) => c.purpose === "ghl_web_chat" || c.purpose === "website_chat");
    const q = chatSearch.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((chat) => {
      const haystack = [
        chat.customer_phone ?? "",
        chat.summary,
        chat.transcript,
        ...chat.orders.map((o) => o.order_number),
        ...chat.reservations.map((r) => r.reservation_number),
        ...chat.enquiries.map((e) => e.status),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [workspaceQuery.data?.conversations, chatSearch]);

  const selectedCall = useMemo(() => {
    if (!selectedCallId) return null;
    const fromConversations = workspaceQuery.data?.conversations.find(
      (c) => c.id === selectedCallId,
    );
    if (fromConversations) return fromConversations;
    const fromEnquiry = enrichedEnquiries.find((e) => e.call?.id === selectedCallId)?.call;
    if (!fromEnquiry) return null;
    return {
      ...fromEnquiry,
      customer_phone: null as string | null,
      orders: [] as { id: string; order_number: string }[],
      reservations: [] as { id: string; reservation_number: string }[],
      enquiries: [] as { id: string; status: string }[],
    };
  }, [selectedCallId, workspaceQuery.data?.conversations, enrichedEnquiries]);

  return (
    <>
      <PageHeading
        eyebrow="Customer care"
        title="Enquiries"
        description="Review unsolved callback & owner requests, solved Q&A enquiries, and full web chat conversations."
        actions={
          <Button
            type="button"
            variant={activeTab === "chats" ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab(activeTab === "chats" ? "enquiries" : "chats")}
          >
            <MessageSquare className="size-4" />
            {activeTab === "chats"
              ? "Back to Enquiries"
              : `All Chat Conversations (${chatConversations.length})`}
          </Button>
        }
      />

      {/* Main View Tabs */}
      <div className="mb-5 flex flex-wrap items-center gap-2 border-b pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("enquiries")}
          className={cn(
            "rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
            activeTab === "enquiries"
              ? "bg-sidebar text-sidebar-foreground shadow-sm"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          Enquiries ({summary.total})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("chats")}
          className={cn(
            "rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
            activeTab === "chats"
              ? "bg-sidebar text-sidebar-foreground shadow-sm"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          All Chat Conversations ({chatConversations.length})
        </button>
      </div>

      {workspaceQuery.isLoading ? (
        <LoaderCircle className="mx-auto my-20 animate-spin text-primary" />
      ) : activeTab === "enquiries" ? (
        <div className="space-y-5">
          {/* Enquiry Summary KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border bg-card px-4 py-3.5 shadow-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Total Enquiries
              </p>
              <p className="mt-1 font-sans text-2xl font-bold text-foreground">{summary.total}</p>
            </div>
            <div className="rounded-xl border bg-amber-500/5 px-4 py-3.5 shadow-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Unsolved
              </p>
              <p className="mt-1 font-sans text-2xl font-bold text-amber-700 dark:text-amber-400">
                {summary.unsolved}
              </p>
            </div>
            <div className="rounded-xl border bg-emerald-500/5 px-4 py-3.5 shadow-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Solved
              </p>
              <p className="mt-1 font-sans text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                {summary.solved}
              </p>
            </div>
            <div className="rounded-xl border bg-card px-4 py-3.5 shadow-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Channels
              </p>
              <p className="mt-1 text-xs font-medium text-foreground">
                {summary.phoneCount} Phone · {summary.webChatCount} Chat · {summary.webCallCount}{" "}
                Web Call
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-3.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", `All (${summary.total})`],
                  ["unsolved", `Unsolved (${summary.unsolved})`],
                  ["solved", `Solved (${summary.solved})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBucketFilter(key)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    bucketFilter === key
                      ? "bg-sidebar text-sidebar-foreground"
                      : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by channel"
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as "all" | EnquiryChannelKey)}
                className="h-9 rounded-lg border bg-background px-2.5 text-xs font-medium"
              >
                <option value="all">All Channels</option>
                <option value="phone">Phone call</option>
                <option value="web_chat">Web Chat</option>
                <option value="web_call">Web Call</option>
              </select>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, phone, enquiry…"
                  className="h-9 w-56 pl-8 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Enquiries Table */}
          {filteredEnquiries.length > 0 ? (
            <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Channel &amp; Type</TableHead>
                    <TableHead>Enquiry Summary</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Received</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEnquiries.map((row) => {
                    const isSolved = row.bucket === "solved";
                    const call = row.call;
                    const readyRecording =
                      call?.call_recordings.find((r) => r.status === "ready") ??
                      call?.call_recordings[0];
                    const isPlayingHere = Boolean(call && inlineAudio?.callId === call.id);

                    return (
                      <Fragment key={row.id}>
                        <TableRow>
                          <TableCell className="align-top">
                            <p className="font-medium text-foreground">
                              {row.customer_name?.trim() || "Website / phone guest"}
                            </p>
                            {row.customer_phone ? (
                              <a
                                href={`tel:${row.customer_phone}`}
                                className="mt-0.5 inline-block text-xs text-primary hover:underline"
                              >
                                {row.customer_phone}
                              </a>
                            ) : (
                              <span className="text-xs text-muted-foreground">No phone left</span>
                            )}
                          </TableCell>
                          <TableCell className="align-top">
                            <div className="flex flex-col items-start gap-1">
                              <Badge variant="secondary">
                                {enquiryChannelLabel(row.channelKey)}
                              </Badge>
                              <span className="text-[11px] font-medium text-muted-foreground">
                                {enquiryTypeLabel(row.enquiry_type, row.reason)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="max-w-md align-top whitespace-normal">
                            <p className="text-xs leading-5 text-foreground">{row.reason}</p>
                            {row.resolution_note?.trim() && (
                              <p className="mt-1 rounded-md bg-muted px-2 py-1 text-[11px] text-muted-foreground">
                                Staff note: {row.resolution_note}
                              </p>
                            )}
                            {row.auto_resolved && isSolved && (
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                Answered automatically by AI assistant
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="align-top">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                isSolved
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                  : "bg-amber-500/15 text-amber-700 dark:text-amber-400",
                              )}
                            >
                              {isSolved ? (
                                <CheckCircle2 className="size-3" />
                              ) : (
                                <Clock3 className="size-3" />
                              )}
                              {enquiryStatusLabel(row.bucket)}
                            </span>
                          </TableCell>
                          <TableCell className="align-top text-xs text-muted-foreground">
                            {formatDateTime(row.created_at, restaurant!.timezone)}
                          </TableCell>
                          <TableCell className="align-top text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {!isSolved ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={statusMutation.isPending}
                                  onClick={() => {
                                    setResolveTarget({
                                      id: row.id,
                                      customerName: row.customer_name || "Guest",
                                      customerPhone: row.customer_phone,
                                      reason: row.reason,
                                      existingNote: row.resolution_note ?? "",
                                    });
                                    setResolutionNote(row.resolution_note ?? "");
                                  }}
                                >
                                  <CheckCircle2 className="size-3.5" />
                                  Mark Solved
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={statusMutation.isPending}
                                  onClick={() =>
                                    statusMutation.mutate({
                                      enquiryId: row.id,
                                      target: "unsolved",
                                    })
                                  }
                                >
                                  <RotateCcw className="size-3.5" />
                                  Reopen
                                </Button>
                              )}

                              {call && call.purpose !== "ghl_web_chat" && (
                                <OrderCallRecordingButton
                                  callId={call.id}
                                  restaurantId={restaurantId}
                                  recording={readyRecording}
                                  canSync={canSyncLogs}
                                  isPlaying={isPlayingHere}
                                  onPlay={(url) => setInlineAudio({ callId: call.id, url })}
                                  onStop={() => setInlineAudio(null)}
                                />
                              )}

                              {call && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setSelectedCallId(call.id)}
                                >
                                  <MessageSquareText className="size-3.5" />
                                  {row.channelKey === "web_chat" ? "View chat" : "Transcript"}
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
            <div className="rounded-3xl border border-dashed bg-card px-6 py-16 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                <PhoneCall />
              </span>
              <h2 className="mt-4 text-xl font-semibold">No matching enquiries</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                {bucketFilter === "unsolved"
                  ? "All caught up! There are no unsolved callbacks or owner requests right now."
                  : "Callback requests, owner follow-ups, and general Q&A enquiries from phone and chat will appear here."}
              </p>
            </div>
          )}
        </div>
      ) : (
        /* All Chat Conversations Tab */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-3.5 shadow-sm">
            <div>
              <p className="text-sm font-semibold text-foreground">All Web Chat Conversations</p>
              <p className="text-xs text-muted-foreground">
                Browse every website chat thread across orders, bookings, callbacks, and questions.
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="Search phone, order ID, message…"
                className="h-9 w-64 pl-8 text-xs"
              />
            </div>
          </div>

          {chatConversations.length > 0 ? (
            <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Contact</TableHead>
                    <TableHead>Linked Activity</TableHead>
                    <TableHead>Conversation Summary / Preview</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {chatConversations.map((chat) => {
                    const preview =
                      chat.summary?.trim() ||
                      chat.transcript?.trim() ||
                      "No chat messages synced yet.";
                    return (
                      <TableRow key={chat.id}>
                        <TableCell className="align-top">
                          <p className="font-medium text-foreground">
                            {chat.customer_phone || "Website visitor"}
                          </p>
                          <Badge variant="secondary" className="mt-1">
                            Web Chat
                          </Badge>
                        </TableCell>
                        <TableCell className="align-top">
                          <div className="flex flex-wrap gap-1">
                            {chat.orders.map((order) => (
                              <Badge key={order.id} variant="outline" className="text-[11px]">
                                Order {order.order_number}
                              </Badge>
                            ))}
                            {chat.reservations.map((res) => (
                              <Badge key={res.id} variant="outline" className="text-[11px]">
                                Booking {res.reservation_number}
                              </Badge>
                            ))}
                            {chat.enquiries.map((enq) => (
                              <Badge
                                key={enq.id}
                                variant="secondary"
                                className="text-[11px] capitalize"
                              >
                                Enquiry ({enquiryStatusLabel(enquiryBucket(enq.status))})
                              </Badge>
                            ))}
                            {!chat.orders.length &&
                              !chat.reservations.length &&
                              !chat.enquiries.length && (
                                <span className="text-xs text-muted-foreground">General chat</span>
                              )}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-md align-top whitespace-normal">
                          <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">
                            {preview}
                          </p>
                        </TableCell>
                        <TableCell className="align-top text-xs text-muted-foreground">
                          {formatDateTime(chat.started_at, restaurant!.timezone)}
                        </TableCell>
                        <TableCell className="align-top text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {canSyncLogs && !chat.transcript && (
                              <SyncCallLogsButton
                                callId={chat.id}
                                restaurantId={restaurantId}
                                purpose={chat.purpose}
                              />
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedCallId(chat.id)}
                            >
                              <MessageSquareText className="size-3.5" />
                              View full chat
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed bg-card px-6 py-16 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                <MessageSquare />
              </span>
              <h2 className="mt-4 text-xl font-semibold">No chat conversations yet</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Completed and synced web chat conversations will appear here.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Mark Solved Modal */}
      <Dialog
        open={Boolean(resolveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setResolveTarget(null);
            setResolutionNote("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Mark enquiry as solved</DialogTitle>
            <DialogDescription>
              {resolveTarget?.customerName}
              {resolveTarget?.customerPhone ? ` · ${resolveTarget.customerPhone}` : ""}
            </DialogDescription>
          </DialogHeader>
          {resolveTarget && (
            <div className="space-y-4 text-sm">
              <div className="rounded-xl bg-muted/60 p-3 text-xs leading-5 text-foreground">
                {resolveTarget.reason}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="resolution-note" className="text-xs font-semibold">
                  Resolution note (optional)
                </Label>
                <Textarea
                  id="resolution-note"
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="e.g. Called customer back, confirmed opening hours / payment on pickup"
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setResolveTarget(null);
                    setResolutionNote("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({
                      enquiryId: resolveTarget.id,
                      target: "solved",
                      resolutionNote: resolutionNote.trim(),
                    })
                  }
                >
                  {statusMutation.isPending && <LoaderCircle className="size-4 animate-spin" />}
                  Mark Solved
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Full Chat / Transcript Modal */}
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
                ? "Web chat conversation"
                : "Call recording & transcript"}
            </DialogTitle>
            <DialogDescription>
              {selectedCall?.customer_phone || "Website / unknown caller"} ·{" "}
              {selectedCall ? formatDateTime(selectedCall.started_at, restaurant!.timezone) : ""}
              {selectedCall?.usage_seconds
                ? ` · ${formatRecordingLength(selectedCall.usage_seconds)}`
                : ""}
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
                      restaurantId={restaurantId}
                      purpose={selectedCall.purpose}
                      label={
                        selectedCall.purpose === "ghl_web_chat" && selectedCall.transcript
                          ? "Refresh full chat"
                          : undefined
                      }
                    />
                  )}
              </div>
              {selectedCall.call_recordings.map((recording) => (
                <CallRecordingPlayer
                  key={recording.id}
                  recording={recording}
                  restaurantId={restaurantId}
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
