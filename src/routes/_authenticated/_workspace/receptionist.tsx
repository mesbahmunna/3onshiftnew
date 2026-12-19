import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createFileRoute } from "@tanstack/react-router";
import { AudioLines, CheckCircle2, LoaderCircle, Mic, MicOff, Phone, PhoneOff, Play, ShieldCheck } from "lucide-react";
import { PageHeading } from "@/components/app-shell";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { createVoiceAccess } from "@/lib/voice-access.functions";
import { QUIET_CALL_LIMIT_SECONDS, QUIET_CALL_WARNING_SECONDS, quietSecondsLeft } from "@/lib/test-call-rules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_workspace/receptionist")({
  head: () => ({ meta: [
    { title: "Test your AI receptionist | 3onShift" },
    { name: "description", content: "Test restaurant pickup, delivery, reservation and menu-question conversations with your AI receptionist." },
    { property: "og:title", content: "Test your 3onShift AI receptionist" },
    { property: "og:description", content: "Hear your restaurant receptionist and test a complete order or reservation." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ReceptionistPage,
});

type Caption = { speaker: "You" | "Receptionist"; text: string };

function ReceptionistPage() {
  const { restaurant } = useRestaurant();
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [operation, setOperation] = useState("");
  const [starting, setStarting] = useState(false);
  const captionRef = useRef<Caption[]>([]);
  const [endpoint, setEndpoint] = useState("");
  const voice = useLiveVoice({ ...(endpoint ? { url: endpoint } : {}), onEvent: handleEvent });
  const lastActivity = useRef(0);
  const [quietWarning, setQuietWarning] = useState<number | null>(null);
  const [endedQuiet, setEndedQuiet] = useState(false);
  const connected = voice.status === "connected";
  const stopCall = voice.stop;

  // Voice time is the main cost of a test call, so a call nobody is speaking on ends by itself.
  useEffect(() => {
    if (!connected) { setQuietWarning(null); return; }
    lastActivity.current = Date.now();
    const timer = setInterval(() => {
      const left = quietSecondsLeft(lastActivity.current, Date.now());
      if (left === 0) { setEndedQuiet(true); stopCall(); }
      else setQuietWarning(left <= QUIET_CALL_WARNING_SECONDS ? left : null);
    }, 1000);
    return () => clearInterval(timer);
  }, [connected, stopCall]);

  function keepCallOpen() { lastActivity.current = Date.now(); setQuietWarning(null); }

  function handleEvent(event: LiveEvent) {
    if (event.type === "session.input_transcript.delta" || event.type === "session.output_transcript.delta") {
      const speaker = event.type === "session.input_transcript.delta" ? "You" as const : "Receptionist" as const;
      const delta = typeof event["delta"] === "string" ? event["delta"] : "";
      if (!delta) return;
      lastActivity.current = Date.now();
      const next = [...captionRef.current];
      const last = next[next.length - 1];
      if (last?.speaker === speaker) next[next.length - 1] = { ...last, text: last.text + delta };
      else next.push({ speaker, text: delta });
      captionRef.current = next;
      setCaptions(next);
    }
    if (event.type === "app.operation.update" && typeof event["message"] === "string") { lastActivity.current = Date.now(); setOperation(event["message"]); }
    if (event.type === "app.closed") setStarting(false);
  }

  async function start() {
    setStarting(true);
    setCaptions([]); captionRef.current = []; setOperation(""); setEndedQuiet(false);
    try {
      const { token } = await createVoiceAccess({ data: { restaurantId: restaurant!.id } });
      const url = `/api/live?token=${encodeURIComponent(token)}`;
      flushSync(() => setEndpoint(url));
      voice.start();
    } catch (error) {
      setStarting(false);
      console.error(error);
    }
  }

  return <><PageHeading eyebrow="Practice before service" title="Test your AI receptionist" description={`Speak with ${restaurant!.receptionist_name} using ${restaurant!.name}’s actual menu, opening hours and service rules.`} />
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <section className="overflow-hidden rounded-3xl border bg-sidebar text-sidebar-foreground shadow-sm">
        <div className="flex items-center justify-between border-b border-sidebar-border p-5"><div className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-2xl bg-sidebar-accent"><AudioLines /></span><div><p className="font-sans text-sm font-semibold">{restaurant!.receptionist_name}</p><p className="mt-1 text-xs text-sidebar-foreground/55">{restaurant!.voice === "ripple" ? "Ripple · masculine Australian" : "Quartz · feminine Australian"}</p></div></div><Status status={voice.status} /></div>
        <div className="flex min-h-[360px] flex-col items-center justify-center p-6 text-center sm:p-10">
          <div className={cn("flex size-28 items-center justify-center rounded-full border border-sidebar-border bg-sidebar-accent/50 transition-transform", voice.status === "connected" && "scale-105 shadow-[0_0_0_12px_color-mix(in_oklab,var(--sidebar-accent)_60%,transparent)]")}><Mic className="size-9 text-primary" /></div>
          <h2 className="mt-7 text-3xl font-semibold">{voice.status === "connected" ? "I’m listening" : voice.status === "connecting" ? "Connecting your call…" : voice.status === "stopping" ? "Ending the call…" : "Ready when you are"}</h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-sidebar-foreground/55">Try “I’d like a pickup order”, “Can I book a table for four?”, “Do you deliver to my postcode?” or “What vegetarian dishes do you have?”</p>
          {connected && quietWarning !== null && <div role="status" className="mt-4 flex max-w-lg flex-wrap items-center justify-center gap-3 rounded-xl bg-sidebar-accent px-4 py-3 text-sm text-sidebar-foreground"><span>It’s been quiet — this call ends in {quietWarning} seconds.</span><Button size="sm" variant="secondary" onClick={keepCallOpen} className="rounded-full">Stay on the call</Button></div>}
          {endedQuiet && !connected && voice.status !== "connecting" && <p role="status" className="mt-4 max-w-lg rounded-xl bg-sidebar-accent px-4 py-3 text-sm text-sidebar-foreground">The call ended after {QUIET_CALL_LIMIT_SECONDS} seconds of quiet. Start a new test call any time.</p>}
          {voice.error && <p role="alert" className="mt-4 max-w-lg rounded-xl bg-destructive/15 px-4 py-3 text-sm text-sidebar-foreground">{voice.error}</p>}
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {voice.status !== "connected" && voice.status !== "connecting" && voice.status !== "stopping" && <Button size="lg" onClick={start} disabled={starting} className="rounded-full px-6">{starting && <LoaderCircle className="animate-spin" />}<Phone /> Start test call</Button>}
            {(voice.status === "connected" || voice.status === "connecting") && <><Button size="lg" variant="secondary" onClick={() => voice.setMuted(!voice.muted)} className="rounded-full">{voice.muted ? <Mic /> : <MicOff />}{voice.muted ? "Unmute" : "Mute"}</Button><Button size="lg" variant="destructive" onClick={voice.stop} className="rounded-full"><PhoneOff /> End call</Button></>}
            {voice.playbackBlocked && <Button size="lg" variant="secondary" onClick={voice.resumePlayback}><Play /> Play receptionist audio</Button>}
          </div>
          <audio ref={voice.audioRef} controls className="mt-6 w-full max-w-md" />
        </div>
      </section>
      <aside className="space-y-6">
        <section className="rounded-3xl border bg-card p-5 shadow-sm"><div className="flex items-center gap-2"><ShieldCheck className="size-5 text-success" /><h2 className="font-sans text-base font-semibold">Confirmation protected</h2></div><p className="mt-3 text-sm leading-6 text-muted-foreground">Orders and bookings are prepared first. The receptionist must read back the details and receive your confirmation before saving.</p>{operation && <p className="mt-4 rounded-xl bg-secondary p-3 text-sm text-secondary-foreground">{operation}</p>}</section>
        <section className="rounded-3xl border bg-card p-5 shadow-sm"><h2 className="font-sans text-base font-semibold">Live captions</h2><div className="mt-4 max-h-[420px] space-y-4 overflow-y-auto">{captions.length ? captions.map((caption, index) => <div key={index} className={cn("rounded-2xl p-3 text-sm leading-6", caption.speaker === "You" ? "ml-5 bg-accent text-accent-foreground" : "mr-5 bg-muted")}><p className="mb-1 text-[10px] font-bold uppercase tracking-wider opacity-65">{caption.speaker}</p>{caption.text}</div>) : <p className="py-8 text-center text-sm text-muted-foreground">Your conversation captions will appear here.</p>}</div></section>
        <section className="rounded-3xl border bg-card p-5 text-sm leading-6 text-muted-foreground shadow-sm"><CheckCircle2 className="mb-3 size-5 text-success" /> After confirming a test order, open <strong className="text-foreground">Live orders</strong> and print its kitchen ticket. Test data is clearly labelled.</section>
      </aside>
    </div>
  </>;
}
function Status({ status }: { status: string }) { return <span className="flex items-center gap-2 rounded-full border border-sidebar-border px-3 py-1.5 text-xs capitalize text-sidebar-foreground/65"><span className={cn("size-2 rounded-full", status === "connected" ? "bg-success" : "bg-warning")} />{status}</span>; }
