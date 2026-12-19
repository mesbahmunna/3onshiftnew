import { useEffect, useState } from "react";
import {
  CalendarCheck2,
  CalendarDays,
  CreditCard,
  Headphones,
  MessageSquare,
  Pause,
  PhoneCall,
  Play,
  Printer,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEFAULT_REGION, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

type FlowKey = "all" | "phone" | "chat" | "booking";
const DEMO_ORDER: Exclude<FlowKey, "all">[] = ["phone", "chat", "booking"];

const INPUTS: {
  key: Exclude<FlowKey, "all">;
  icon: typeof PhoneCall;
  title: string;
  description: string;
  liveSample: string;
  liveBadge: string;
}[] = [
  {
    key: "phone",
    icon: PhoneCall,
    title: "Phone Ordering",
    description: "Customers call your restaurant and place orders through a natural AI conversation.",
    liveSample: "2 × Woodfired Margherita · $44.00",
    liveBadge: "SMS pay link sent",
  },
  {
    key: "chat",
    icon: MessageSquare,
    title: "AI Website Ordering",
    description:
      "Customers chat or speak with your AI directly on your website to explore your menu and place orders.",
    liveSample: "1 × Pad Thai + 2 × Spring Rolls · $36.00",
    liveBadge: "Paid in chat · DL-9C14",
  },
  {
    key: "booking",
    icon: CalendarDays,
    title: "Table Booking",
    description: "Customers request a table over the phone or through your website.",
    liveSample: "Table for 4 · Fri 7:30 PM",
    liveBadge: "Confirmed · RES-4821",
  },
];

const OUTCOMES: {
  key: string;
  flows: Exclude<FlowKey, "all">[];
  icon: typeof CreditCard;
  title: string;
  description: string;
}[] = [
  {
    key: "payments",
    flows: ["phone", "chat"],
    icon: CreditCard,
    title: "Automated Payments",
    description:
      "Customers receive an itemised order summary and secure payment link via SMS or website chat.",
  },
  {
    key: "kitchen",
    flows: ["phone", "chat"],
    icon: Printer,
    title: "Orders Sent to Kitchen",
    description:
      "Once payment or order confirmation is received, the order is automatically printed or displayed on your restaurant's device.",
  },
  {
    key: "reservations",
    flows: ["booking"],
    icon: CalendarCheck2,
    title: "Reservations Confirmed",
    description:
      "Bookings are automatically recorded, customers receive confirmation and your restaurant is notified.",
  },
];

const AI_CAPABILITIES = [
  "Understands customer requests.",
  "Checks your menu and pricing.",
  "Recommends specials and add-ons.",
  "Checks table availability.",
  "Confirms order and booking details.",
  "Initiates payment requests.",
];

const WAVE_BARS = [30, 62, 90, 48, 100, 72, 42, 84, 56, 34];

export function RestaurantFlowSection({ region = DEFAULT_REGION }: { region?: RegionConfig }) {
  const [selected, setSelected] = useState<FlowKey>("phone");
  const [paused, setPaused] = useState(false);
  const [capIndex, setCapIndex] = useState(0);
  const [cycleKey, setCycleKey] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCapIndex((prev) => (prev + 1) % AI_CAPABILITIES.length);
    }, 2400);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setSelected((prev) => {
        if (prev === "all") return "phone";
        return DEMO_ORDER[(DEMO_ORDER.indexOf(prev) + 1) % DEMO_ORDER.length]!;
      });
    }, 4200);
    return () => window.clearInterval(id);
  }, [paused, cycleKey]);

  const activeInput = INPUTS.find((i) => i.key === selected) ?? INPUTS[0]!;

  function handleReplay() {
    setSelected("phone");
    setPaused(false);
    setCycleKey((k) => k + 1);
  }

  return (
    <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-10 lg:py-24">
      <style>{`
        @keyframes flowDashMove {
          to { stroke-dashoffset: -22; }
        }
        .flow-dash-animated {
          animation: flowDashMove 1.1s linear infinite;
        }
      `}</style>

      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          HOW 3ONSHIFT WORKS
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          From First Contact <span className="text-primary">to Final Confirmation.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          From taking phone orders and processing website orders to managing table bookings,
          3onShift connects your customers directly with your restaurant, automatically.
        </p>
      </div>

      {/* Demo Switcher & Playback Controls */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {INPUTS.map((item) => {
          const isActive = selected === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setSelected(item.key);
                setPaused(true);
              }}
              className={cn(
                "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
                isActive
                  ? "border-[#102D19] bg-[#102D19] text-white"
                  : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {item.title}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setSelected("all");
            setPaused(true);
          }}
          className={cn(
            "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
            selected === "all"
              ? "border-[#102D19] bg-[#102D19] text-white"
              : "bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          Show All
        </button>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
          aria-label={paused ? "Play demonstration" : "Pause demonstration"}
        >
          {paused ? <Play className="size-3.5 text-primary" /> : <Pause className="size-3.5 text-primary" />}
          {paused ? "Play" : "Pause"}
        </button>
        <button
          type="button"
          onClick={handleReplay}
          className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
          aria-label="Replay demonstration"
        >
          <RotateCcw className="size-3.5 text-primary" /> Replay
        </button>
      </div>

      {/* 3-Stage Animated Flowchart */}
      <div className="mt-6 rounded-[2.25rem] border bg-card p-5 shadow-sm sm:p-8 lg:p-10">
        <div className="grid items-stretch gap-6 lg:grid-cols-[1fr_72px_1.05fr_72px_1fr] lg:items-center lg:gap-0">
          {/* Stage 1 – Customer Connects */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
              Stage 1 · Customer Connects
            </p>
            {INPUTS.map((item) => {
              const Icon = item.icon;
              const isHighlighted = selected === "all" || selected === item.key;
              const isActive = selected === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setSelected(isActive ? "all" : item.key);
                    setPaused(true);
                  }}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-all",
                    isActive
                      ? "border-primary bg-primary/5 shadow-sm"
                      : isHighlighted
                        ? "bg-background hover:border-primary/40"
                        : "bg-background/60 opacity-40 hover:opacity-80",
                  )}
                >
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-foreground">{item.title}</span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                      {item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Left Curved Dashed SVG Connectors (all 3 Stage 1 cards → Stage 2) */}
          <div
            className="hidden h-full min-h-[280px] w-[72px] items-center justify-center lg:flex"
            aria-hidden="true"
          >
            <svg viewBox="0 0 80 300" preserveAspectRatio="none" className="h-[88%] w-full overflow-visible">
              <path
                d="M 0 50 C 40 50, 40 125, 80 125"
                fill="none"
                stroke="#F35C02"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                strokeLinecap="round"
                className={cn(
                  "transition-opacity duration-300",
                  !paused && (selected === "all" || selected === "phone") && "flow-dash-animated",
                )}
                opacity={selected === "all" || selected === "phone" ? 0.95 : 0.16}
              />
              <path
                d="M 0 150 C 35 150, 45 150, 80 150"
                fill="none"
                stroke="#F35C02"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                strokeLinecap="round"
                className={cn(
                  "transition-opacity duration-300",
                  !paused && (selected === "all" || selected === "chat") && "flow-dash-animated",
                )}
                opacity={selected === "all" || selected === "chat" ? 0.95 : 0.16}
              />
              <path
                d="M 0 250 C 40 250, 40 175, 80 175"
                fill="none"
                stroke="#F35C02"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                strokeLinecap="round"
                className={cn(
                  "transition-opacity duration-300",
                  !paused && (selected === "all" || selected === "booking") && "flow-dash-animated",
                )}
                opacity={selected === "all" || selected === "booking" ? 0.95 : 0.16}
              />
            </svg>
          </div>

          {/* Stage 2 – AI Takes Care of It */}
          <div className="relative rounded-3xl border border-[#F35C02]/40 bg-[#102D19] p-6 text-center text-white shadow-[0_0_45px_-12px_rgba(243,92,2,0.45)]">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F35C02]">
              Stage 2 · AI Takes Care of It
            </p>

            {/* Animated AI Voice Waveform */}
            <div className="mt-5 flex h-12 items-center justify-center gap-1.5" aria-hidden="true">
              {WAVE_BARS.map((h, i) => (
                <span
                  key={i}
                  className="w-1.5 rounded-full bg-[#F35C02]"
                  style={{
                    height: `${h}%`,
                    animation: paused
                      ? "none"
                      : `pulse ${1.0 + (i % 4) * 0.22}s ease-in-out ${i * 0.09}s infinite alternate`,
                  }}
                />
              ))}
            </div>

            <div className="mt-4 inline-flex items-center justify-center rounded-lg bg-white px-3 py-1.5">
              <img
                src="/3onshift-logo.png"
                alt="3onShift"
                width={640}
                height={176}
                className="h-6 w-auto object-contain"
              />
            </div>

            <h3 className="mt-4 text-lg font-semibold text-white">Your AI Restaurant Assistant</h3>

            {/* Live Order / Booking Sample */}
            <div className="mt-3 rounded-xl border border-[#F35C02]/30 bg-black/25 px-3.5 py-2.5 text-left">
              <p className="text-[11px] font-semibold text-[#F35C02]">{activeInput.liveBadge}</p>
              <p className="mt-0.5 text-xs font-medium text-white">{activeInput.liveSample}</p>
            </div>

            {/* Rotating Animated Capability Message */}
            <div className="mt-3 flex min-h-[40px] items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 py-2">
              <p key={capIndex} className="text-xs font-medium text-white/90 animate-in fade-in duration-300">
                {AI_CAPABILITIES[capIndex]}
              </p>
            </div>

            <p className="mt-3 text-[11px] font-medium text-white/70">
              Trained on your menu. Configured to your business.
            </p>
          </div>

          {/* Right Curved Dashed SVG Connectors (Stage 2 → all 3 Stage 3 cards) */}
          <div
            className="hidden h-full min-h-[280px] w-[72px] items-center justify-center lg:flex"
            aria-hidden="true"
          >
            <svg viewBox="0 0 80 300" preserveAspectRatio="none" className="h-[88%] w-full overflow-visible">
              <defs>
                <marker
                  id="flow-arrow-orange"
                  viewBox="0 0 10 10"
                  refX="7"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#F35C02" />
                </marker>
              </defs>
              <path
                d="M 0 125 C 40 125, 40 50, 74 50"
                fill="none"
                stroke="#F35C02"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                strokeLinecap="round"
                markerEnd="url(#flow-arrow-orange)"
                className={cn(
                  "transition-opacity duration-300",
                  !paused && (selected === "all" || selected === "phone" || selected === "chat") && "flow-dash-animated",
                )}
                opacity={selected === "all" || selected === "phone" || selected === "chat" ? 0.95 : 0.16}
              />
              <path
                d="M 0 150 C 35 150, 45 150, 74 150"
                fill="none"
                stroke="#F35C02"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                strokeLinecap="round"
                markerEnd="url(#flow-arrow-orange)"
                className={cn(
                  "transition-opacity duration-300",
                  !paused && (selected === "all" || selected === "phone" || selected === "chat") && "flow-dash-animated",
                )}
                opacity={selected === "all" || selected === "phone" || selected === "chat" ? 0.95 : 0.16}
              />
              <path
                d="M 0 175 C 40 175, 40 250, 74 250"
                fill="none"
                stroke="#F35C02"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                strokeLinecap="round"
                markerEnd="url(#flow-arrow-orange)"
                className={cn(
                  "transition-opacity duration-300",
                  !paused && (selected === "all" || selected === "booking") && "flow-dash-animated",
                )}
                opacity={selected === "all" || selected === "booking" ? 0.95 : 0.16}
              />
            </svg>
          </div>

          {/* Stage 3 – Automation in Action */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
              Stage 3 · Automation in Action
            </p>
            {OUTCOMES.map((item) => {
              const Icon = item.icon;
              const isHighlighted = selected === "all" || item.flows.includes(selected);
              return (
                <div
                  key={item.key}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border p-4 transition-all",
                    isHighlighted
                      ? "border-emerald-200 bg-emerald-50/60"
                      : "bg-background/60 opacity-40",
                  )}
                >
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#102D19]">{item.title}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Centre – Human Support */}
        <div className="mt-8 flex justify-center border-t pt-6">
          <div className="flex max-w-xl items-start gap-3 rounded-2xl border bg-background px-5 py-3.5 text-left">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Headphones className="size-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-foreground">Your Team Stays in Control</p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                When a customer needs personal assistance or has a special request, your AI can
                involve your team.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
