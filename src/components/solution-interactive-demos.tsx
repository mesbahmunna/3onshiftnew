import { useEffect, useState } from "react";
import {
  Bot,
  CalendarDays,
  Check,
  Clock,
  CreditCard,
  LoaderCircle,
  MessageSquare,
  Phone,
  Printer,
  Square,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePublicVoicePlayer } from "@/hooks/use-public-voice-player";
import type { SolutionSlug } from "@/lib/marketing-data";
import { demoWidgetSrc } from "@/lib/marketing-demo";
import { DEFAULT_REGION, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";
import { PUBLIC_CUISINE_VOICE_SCRIPTS, type PublicAuAgentVoiceId } from "@/lib/voice-config";

/** Section 5 interactive try-it strip tailored to each solution detail page. */
export function SolutionInteractiveDemo({
  slug,
  region = DEFAULT_REGION,
}: {
  slug: SolutionSlug;
  region?: RegionConfig;
}) {
  if (slug === "ai-phone-receptionist") return <PhoneSmsFlowDemo region={region} />;
  if (slug === "website-widget") return <WidgetCustomiserDemo region={region} />;
  return <ReservationSlotDemo />;
}

const QUICK_CUISINES = [
  {
    id: "pizza",
    label: "Pizza",
    greeting: "Thanks for calling Tony’s Woodfire! Are you calling for pickup or delivery tonight?",
    order: "2× Large Margherita + Garlic Focaccia ($50.00 AUD)",
  },
  {
    id: "thai",
    label: "Thai",
    greeting:
      "Thanks for calling Siam Lotus! Mild, medium or hot on your Pad Thai, and any allergies?",
    order: "1× Green Curry + 1× Pad Thai Chicken ($42.50 AUD)",
  },
  {
    id: "indian",
    label: "Indian",
    greeting:
      "Welcome to Saffron Curry House! Ready for pickup or delivery — shall I add garlic naan?",
    order: "Butter Chicken + Lamb Rogan Josh + 2 Naan ($54.00 AUD)",
  },
  {
    id: "fishchips",
    label: "Fish & Chips",
    greeting:
      "Thanks for calling Bayside! Grilled or battered flake tonight, and chicken salt on chips?",
    order: "Family Flake Pack + 4 Potato Cakes ($48.00 AUD)",
  },
] as const;

function PhoneSmsFlowDemo({ region }: { region: RegionConfig }) {
  const [cuisineId, setCuisineId] = useState<(typeof QUICK_CUISINES)[number]["id"]>("pizza");
  const [voiceId, setVoiceId] = useState<PublicAuAgentVoiceId>(region.defaultVoiceId);
  const [paid, setPaid] = useState(true);
  const voicePlayer = usePublicVoicePlayer();

  useEffect(() => {
    voicePlayer.stop();
    setVoiceId(region.defaultVoiceId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region.defaultVoiceId]);

  const active = QUICK_CUISINES.find((c) => c.id === cuisineId) ?? QUICK_CUISINES[0];
  const greeting = PUBLIC_CUISINE_VOICE_SCRIPTS[`solution:${active.id}`];

  return (
    <div className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Interactive phone + SMS payment preview
          </p>
          <h3 className="mt-1 text-2xl font-semibold">
            Hear how calls flow from voice confirmation to paid kitchen ticket
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_CUISINES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                voicePlayer.stop();
                setCuisineId(c.id);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                cuisineId === c.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border bg-sidebar p-5 text-sidebar-foreground">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              Voice Greeting Sample
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-full border border-sidebar-border bg-sidebar-accent/40 p-0.5 text-[11px] font-semibold"
                role="group"
                aria-label="Agent voice selector"
              >
                {region.voiceOptions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      voicePlayer.stop();
                      setVoiceId(v.id);
                    }}
                    className={cn(
                      "rounded-full px-2.5 py-1 transition-colors",
                      voiceId === v.id
                        ? "bg-primary text-primary-foreground"
                        : "text-sidebar-foreground/75 hover:text-white",
                    )}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                disabled={voicePlayer.status === "loading"}
                onClick={() => voicePlayer.toggle(`solution:${active.id}`, voiceId)}
                className="rounded-full"
              >
                {voicePlayer.status === "loading" ? (
                  <>
                    <LoaderCircle className="size-3.5 animate-spin" /> Loading…
                  </>
                ) : voicePlayer.status === "playing" ? (
                  <>
                    <Square className="size-3.5" /> Stop
                  </>
                ) : (
                  <>
                    <Volume2 className="size-3.5" /> Play sample
                  </>
                )}
              </Button>
            </div>
          </div>
          <p className="rounded-xl border border-sidebar-border bg-sidebar-accent/60 p-4 text-sm leading-6">
            “{greeting}”
          </p>
          <p className="text-xs text-sidebar-foreground/70">
            Captured order: {active.order.replaceAll("AUD", region.currency)}
          </p>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border bg-muted/35 p-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
              <CreditCard className="size-4" /> SMS Stripe Payment Link
            </span>
            <button
              type="button"
              onClick={() => setPaid((v) => !v)}
              className="rounded-full border bg-card px-3 py-1 text-xs font-semibold hover:bg-muted"
            >
              Toggle: {paid ? "Simulate Paid ✓" : "Simulate Unpaid"}
            </button>
          </div>

          <div className="rounded-xl border bg-card p-4 text-sm">
            <p className="text-xs text-muted-foreground">
              SMS sent to caller ({region.samplePhone}):
            </p>
            <p className="mt-1 font-medium">
              Pay for {active.order.replaceAll("AUD", region.currency)} →{" "}
              <span className="text-primary underline">pay.3onshift.com/o/9c14</span>
            </p>
          </div>

          <div
            className={cn(
              "flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-semibold",
              paid
                ? "border-success/40 bg-success/10 text-success"
                : "border-warning/40 bg-warning/10 text-warning-foreground",
            )}
          >
            <span className="inline-flex items-center gap-2">
              <Printer className="size-4" />
              {paid ? "Paid online — Kitchen ticket printed ✓" : "Awaiting SMS payment before prep"}
            </span>
            <span>{paid ? "PAID" : "PENDING"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const WIDGET_SWATCHES = [
  { hex: "#D95F3B", name: "Terracotta" },
  { hex: "#0f172a", name: "Midnight" },
  { hex: "#1F3A2E", name: "Forest" },
  { hex: "#2563EB", name: "Ocean" },
] as const;

function WidgetCustomiserDemo({ region }: { region: RegionConfig }) {
  const [color, setColor] = useState<string>("#D95F3B");
  const [mode, setMode] = useState<"chat" | "talk">("chat");

  return (
    <div className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Interactive widget theme tester
          </p>
          <h3 className="mt-1 text-2xl font-semibold">
            Preview custom brand colours and switch between Chat &amp; Talk modes
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {WIDGET_SWATCHES.map((s) => (
            <button
              key={s.hex}
              type="button"
              onClick={() => setColor(s.hex)}
              style={{ backgroundColor: s.hex }}
              aria-label={`Select ${s.name} colour`}
              className={cn(
                "size-8 rounded-full border-2 transition-transform",
                color === s.hex ? "scale-110 border-foreground" : "border-white shadow-sm",
              )}
            />
          ))}
        </div>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="space-y-4">
          <div className="inline-flex rounded-full border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => setMode("chat")}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                mode === "chat" ? "bg-foreground text-background" : "text-muted-foreground",
              )}
            >
              Chat mode
            </button>
            <button
              type="button"
              onClick={() => setMode("talk")}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                mode === "talk" ? "bg-foreground text-background" : "text-muted-foreground",
              )}
            >
              Talk mode
            </button>
          </div>
          <p className="text-sm leading-6 text-muted-foreground">
            {mode === "chat"
              ? `Chat with our live AI at a demo restaurant on the right — ask about the menu, place a ${region.pickupWord} order, or book a table.`
              : "Press Start web call in the panel to speak with our live AI at a demo restaurant. Please don't share personal details."}
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border bg-background shadow-lg">
          <iframe
            key={`${color}-${mode}`}
            src={demoWidgetSrc(mode, color)}
            loading="lazy"
            title="3onShift AI Website Wizard live demo"
            allow="microphone"
            className="h-[660px] w-full border-0"
          />
        </div>
      </div>
    </div>
  );
}

const SLOTS_BY_SERVICE = {
  lunch: ["12:00 PM", "12:30 PM", "1:15 PM"],
  dinner: ["6:00 PM", "7:30 PM", "8:15 PM"],
} as const;

function ReservationSlotDemo() {
  const [period, setPeriod] = useState<"lunch" | "dinner">("dinner");
  const [guests, setGuests] = useState(4);
  const [slot, setSlot] = useState("7:30 PM");

  const slots = SLOTS_BY_SERVICE[period];

  return (
    <div className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Interactive inline reservation preview
          </p>
          <h3 className="mt-1 text-2xl font-semibold">
            Test Lunch/Dinner service slots &amp; live party-size availability
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-full border bg-muted p-1 text-xs font-semibold">
            {(["lunch", "dinner"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPeriod(p);
                  setSlot(SLOTS_BY_SERVICE[p][1]);
                }}
                className={cn(
                  "rounded-full px-3.5 py-1 capitalize",
                  period === p ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
                )}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-1 text-xs font-semibold">
            {[2, 4, 6].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setGuests(n)}
                className={cn(
                  "rounded-full px-2.5 py-0.5",
                  guests === n ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                )}
              >
                {n}p
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-6 grid items-center gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Available {period} slots for {guests} guests
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            {slots.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSlot(s)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition-colors",
                  slot === s
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background hover:bg-muted",
                )}
              >
                <Clock className="size-3.5" /> {s}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-success/30 bg-success/10 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-success">
            <CalendarDays className="size-4" /> Table ready — {guests} guests at {slot}
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Shared capacity verified across phone calls, website chat, and your website calendar.
            Includes Google Calendar, `.ics` download, and secure self-service manage link.
          </p>
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Check className="size-3.5 text-success" /> 0% per-cover booking fees
          </p>
        </div>
      </div>
    </div>
  );
}
