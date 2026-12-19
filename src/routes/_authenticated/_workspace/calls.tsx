import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, PhoneCall } from "lucide-react";
import { PageHeading } from "@/components/app-shell";
import { CallRecordingPlayer } from "@/components/call-recording-player";
import { useRestaurant } from "@/components/restaurant-provider";
import { getCalls } from "@/lib/service.functions";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/_workspace/calls")({
  head: () => ({ meta: [
    { title: "Restaurant call history | 3onShift" },
    { name: "description", content: "Review AI receptionist calls, outcomes, summaries and any handover errors." },
    { property: "og:title", content: "Restaurant call history | 3onShift" },
    { property: "og:description", content: "See what happened on every AI receptionist call." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: CallsPage,
});
function CallsPage() {
  const { restaurant, role } = useRestaurant();
  const query = useQuery({ queryKey: ["calls", restaurant!.id], queryFn: () => getCalls({ data: { restaurantId: restaurant!.id } }) });
  return <><PageHeading eyebrow="Accountability" title="Call history" description="Review call outcomes, conversation summaries, recordings and anything that needs staff follow-up." />{query.isLoading ? <LoaderCircle className="mx-auto my-20 animate-spin text-primary" /> : query.data?.length ? <div className="space-y-3">{query.data.map((call) => <article key={call.id} className="rounded-2xl border bg-card p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-sans text-sm font-semibold">{call.customer_phone || "Browser test call"}</p><p className="mt-1 text-xs text-muted-foreground">{formatDateTime(call.started_at, restaurant!.timezone)}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold capitalize">{call.outcome.replaceAll("_", " ")}</span></div>{call.summary && <p className="mt-4 text-sm leading-6 text-muted-foreground">{call.summary}</p>}{call.error_message && <p className="mt-3 text-sm text-destructive">{call.error_message}</p>}{call.call_recordings.map((recording) => <CallRecordingPlayer key={recording.id} recording={recording} restaurantId={restaurant!.id} timezone={restaurant!.timezone} canDelete={role === "owner"} />)}</article>)}</div> : <div className="rounded-3xl border border-dashed bg-card px-6 py-20 text-center"><span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground"><PhoneCall /></span><h2 className="mt-5 text-2xl font-semibold">No calls yet</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">Test your receptionist from the call screen. Completed test and phone calls will appear here.</p></div>}</>;
}
