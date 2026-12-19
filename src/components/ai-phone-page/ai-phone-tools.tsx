import { useState } from "react";
import { ArrowRight, Check, FileUp, LoaderCircle, Sparkles, Square, UtensilsCrossed, Volume2 } from "lucide-react";
import { usePublicVoicePlayer } from "@/hooks/use-public-voice-player";
import type { RegionConfig } from "@/lib/regions";

export function MenuIntelligenceSection() {
  const examples = [
    { q: "Can I get a large pizza?", a: "Certainly. Which pizza would you like?" },
    { q: "Can I have it without onions?", a: "Of course. I'll add that to your order." },
    {
      q: "What's today's special?",
      a: "Our family pizza deal includes two large pizzas and garlic bread.",
    },
    {
      q: "Is the chicken burger available?",
      a: "That item is currently sold out. Would you like to hear our other burger options?",
    },
  ];

  return (
    <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          INTELLIGENT MENU MANAGEMENT
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Your AI Knows <span className="text-primary">What's Cooking.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          Your menu is at the heart of your restaurant. Give your AI the information it needs to
          serve your customers with confidence.
        </p>
      </div>

      {/* 3-Stage Menu Sync Visual */}
      <div className="mt-10 grid items-center gap-4 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        <div className="rounded-3xl border bg-card p-6 text-center shadow-sm">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <FileUp className="size-6" />
          </span>
          <h3 className="mt-4 text-lg font-semibold">Upload Your Menu</h3>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Upload a PDF, photograph or digital copy of your existing menu. Review dishes and
            pricing before going live.
          </p>
        </div>
        <ArrowRight className="mx-auto hidden size-6 text-primary md:block" />
        <div className="rounded-3xl bg-[#102D19] p-6 text-center text-white shadow-lg">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#F35C02] text-white">
            <Sparkles className="size-6" />
          </span>
          <h3 className="mt-4 text-lg font-semibold">Customise Ordering Rules</h3>
          <p className="mt-2 text-xs leading-5 text-white/80">
            Configure portion sizes, flavours, extras, meal combinations, special instructions and
            preparation preferences.
          </p>
        </div>
        <ArrowRight className="mx-auto hidden size-6 text-primary md:block" />
        <div className="rounded-3xl border bg-card p-6 text-center shadow-sm">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-success/15 text-success">
            <UtensilsCrossed className="size-6" />
          </span>
          <h3 className="mt-4 text-lg font-semibold">Keep Everything Updated</h3>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Change prices, update specials and mark items as sold out from your dashboard across
            every channel.
          </p>
        </div>
      </div>

      {/* Customer Request vs AI Response */}
      <div className="mt-10 overflow-hidden rounded-3xl border bg-card shadow-sm">
        <div className="grid grid-cols-2 border-b bg-muted/50 px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <span>Customer Request</span>
          <span>AI Response</span>
        </div>
        <div className="divide-y text-sm">
          {examples.map((row) => (
            <div key={row.q} className="grid gap-2 px-6 py-4 sm:grid-cols-2 sm:gap-6">
              <p className="font-medium text-foreground">“{row.q}”</p>
              <p className="text-muted-foreground">
                <strong className="text-primary">AI:</strong> “{row.a}”
              </p>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-5 text-center text-sm font-semibold text-foreground">
        Your Menu. Your Pricing. Your Rules.
      </p>
    </section>
  );
}

export function UpsellingSection({ region }: { region: RegionConfig }) {
  const sym = region.currencySymbol;

  const rows = [
    { base: `Pizza — ${sym}20`, rec: `Garlic bread — ${sym}6`, total: `${sym}26` },
    { base: `Burger — ${sym}15`, rec: `Chips and drink — ${sym}7`, total: `${sym}22` },
    { base: `Butter chicken — ${sym}22`, rec: `Garlic naan — ${sym}5`, total: `${sym}27` },
    { base: `Pasta — ${sym}24`, rec: `Dessert — ${sym}8`, total: `${sym}32` },
  ];

  return (
    <section className="border-y bg-card/50 py-12">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            TURN CONVERSATIONS INTO OPPORTUNITIES
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            Would You Like <span className="italic text-primary">Fries With That?</span>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
            Your AI assistant can recommend complementary dishes, drinks, desserts, upgrades and
            promotional offers based on your restaurant's menu.
          </p>
        </div>

        <div className="mx-auto mt-10 max-w-4xl">
          {/* Examples table */}
          <div className="overflow-hidden rounded-3xl border bg-card shadow-sm">
            <div className="grid grid-cols-3 border-b bg-muted/50 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <span>Original Order</span>
              <span>AI Recommendation</span>
              <span className="text-right">Order Value</span>
            </div>
            <div className="divide-y text-sm">
              {rows.map((r) => (
                <div key={r.base} className="grid grid-cols-3 items-center px-5 py-4">
                  <span>{r.base}</span>
                  <span className="text-primary font-medium">+ {r.rec}</span>
                  <strong className="text-right text-foreground">{r.total}</strong>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}

const GREETINGS = [
  {
    id: "indian",
    sampleKey: "homepage:indian" as const,
    label: "Indian Restaurant",
    venue: "Spice Garden",
    quote: "Namaste! Welcome to Spice Garden. What would you like to order today?",
  },
  {
    id: "italian",
    sampleKey: "homepage:italian" as const,
    label: "Italian Restaurant",
    venue: "Bella Roma",
    quote: "Ciao! Welcome to Bella Roma. Can I get your favourite pizza started?",
  },
  {
    id: "cafe",
    sampleKey: "homepage:pizza" as const,
    label: "Café",
    venue: "The Coffee House",
    quote: "Good morning! Welcome to The Coffee House. What can I prepare for you today?",
  },
  {
    id: "burger",
    sampleKey: "homepage:burgers" as const,
    label: "Burger Restaurant",
    venue: "Burger Central",
    quote: "Hey! Thanks for calling Burger Central. What are you craving today?",
  },
];

export function PersonalisationSection({ region }: { region: RegionConfig }) {
  const voicePlayer = usePublicVoicePlayer();
  const [activeId, setActiveId] = useState<string | null>(null);

  return (
    <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          MAKE IT YOUR OWN
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Your Customers Should Remember
          <span className="block text-primary">Your Restaurant.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          Choose how your AI welcomes customers, introduces your business, recommends dishes and
          communicates your offers.
        </p>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {GREETINGS.map((g) => {
          const isCurrent = activeId === g.id;
          const isPlaying = isCurrent && voicePlayer.status === "playing";
          const isLoading = isCurrent && voicePlayer.status === "loading";
          return (
            <article key={g.id} className="flex flex-col justify-between rounded-3xl border bg-card p-6 shadow-sm">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary">{g.label}</p>
                <h3 className="mt-1 text-lg font-semibold">{g.venue}</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">“{g.quote}”</p>
              </div>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => {
                  setActiveId(g.id);
                  void voicePlayer.toggle(g.sampleKey, region.defaultVoiceId);
                }}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full border bg-background px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
              >
                {isLoading ? (
                  <LoaderCircle className="size-3.5 animate-spin text-primary" />
                ) : isPlaying ? (
                  <Square className="size-3.5 fill-primary text-primary" />
                ) : (
                  <Volume2 className="size-3.5 text-primary" />
                )}
                {isLoading ? "Loading…" : isPlaying ? "Stop Preview" : "Play Greeting"}
              </button>
            </article>
          );
        })}
      </div>

      <p className="mt-6 text-center text-sm font-semibold text-foreground">
        <Check className="mr-1.5 inline size-4 text-success" />
        Your Name. Your Voice. Your Brand Experience.
      </p>
    </section>
  );
}
