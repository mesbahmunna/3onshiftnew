import { useState } from "react";
import {
  Check,
  CheckCircle2,
  CreditCard,
  Globe,
  MessageSquare,
  Mic,
  Minus,
  MousePointerClick,
  Plus,
  Printer,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { demoWidgetSrc } from "@/lib/marketing-demo";
import type { RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

const SPICE_MENU = [
  { id: "paneer", name: "Paneer Butter Masala", price: 22, tag: "Vegetarian · Mild" },
  { id: "dal", name: "Dal Makhani", price: 20, tag: "Vegetarian · Rich" },
  { id: "naan", name: "Garlic Naan", price: 5, tag: "AI recommended" },
  { id: "rice", name: "Steamed Basmati Rice", price: 5, tag: "Gluten-free" },
  { id: "lassi", name: "Mango Lassi", price: 6, tag: "Chilled drink" },
];

const WAVE_BARS = [32, 68, 96, 54, 100, 74, 42, 86, 58, 34];

export function ChatLiveDemoSection({
  region: _region,
  mode,
  setMode,
}: {
  region: RegionConfig;
  mode: "chat" | "voice";
  setMode: (m: "chat" | "voice") => void;
}) {
  return (
    <section
      id="experience-chat"
      className="mx-auto max-w-7xl scroll-mt-20 px-5 py-12 sm:px-8 lg:px-10"
    >
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          EXPERIENCE IT YOURSELF
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Don't Just Browse the Menu.
          <span className="block text-primary">Have a Conversation With It.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          Talk or chat directly with our live AI restaurant assistant below — ask about the menu,
          customise your meal, or place a sample order.
        </p>
      </div>

      <div className="mx-auto mt-10 max-w-4xl overflow-hidden rounded-[2rem] border bg-card p-4 shadow-xl sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
            <span className="size-2 rounded-full bg-success" /> Live sample · demo restaurant
          </span>
          <div
            role="group"
            aria-label="Choose how to try website ordering"
            className="inline-flex rounded-full border bg-muted/40 p-0.5 text-xs font-semibold"
          >
            {(
              [
                { id: "chat", label: "Chat", icon: MessageSquare },
                { id: "voice", label: "Voice", icon: Mic },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                onClick={() => setMode(id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors",
                  mode === id
                    ? "bg-[#102D19] text-white"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>
        <iframe
          key={mode}
          src={demoWidgetSrc(mode === "voice" ? "talk" : "chat")}
          title="Live sample: website ordering with the AI at a demo restaurant"
          allow="microphone"
          loading="lazy"
          className="h-[min(560px,78svh)] min-h-[440px] w-full rounded-2xl border bg-background"
        />
      </div>
    </section>
  );
}

const JOURNEY = [
  {
    num: "01",
    icon: Globe,
    title: "Customer Visits Your Website",
    text: "Customers discover your restaurant through Google, social media, advertising or a direct website visit.",
  },
  {
    num: "02",
    icon: MousePointerClick,
    title: "Start a Conversation",
    text: "Customers open your AI ordering assistant and choose to type or speak.",
  },
  {
    num: "03",
    icon: UtensilsCrossed,
    title: "Explore the Menu",
    text: "Your AI answers questions, recommends dishes, explains available options and helps customers build their order.",
  },
  {
    num: "04",
    icon: ShoppingBag,
    title: "Customise and Confirm",
    text: "Customers select quantities, variations, extras, pickup or delivery options and review their order summary.",
  },
  {
    num: "05",
    icon: CreditCard,
    title: "Payment Options",
    text: "Customers can receive an SMS payment link when enabled with their itemised order summary, or pay on pickup where you allow it.",
  },
  {
    num: "06",
    icon: Printer,
    title: "Straight to the Kitchen",
    text: "See confirmed orders on your tablet or computer and print kitchen tickets from the dashboard.",
  },
];

export function ChatJourneyAndModesSection({
  onSelectMode,
}: {
  onSelectMode: (m: "chat" | "voice") => void;
}) {
  return (
    <section className="border-y bg-card/50 py-12">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Section 05 — Journey */}
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">HOW IT WORKS</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            From Website Visit <span className="text-primary">to Kitchen Ticket.</span>
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-base text-muted-foreground">
            A smarter, more convenient way for customers to order directly from your restaurant.
          </p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {JOURNEY.map(({ num, icon: Icon, title, text }) => (
            <article key={num} className="rounded-3xl border bg-background p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <span className="text-xs font-bold tracking-wider text-primary">{num}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>

        {/* Animated Branching Flowchart Diagram */}
        <div className="mt-10 rounded-[2rem] border bg-background p-6 shadow-sm sm:p-10">
          <p className="mb-6 text-center text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Complete Order Flow
          </p>
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-0">
            <div className="w-full max-w-xs rounded-2xl border bg-card px-5 py-3 text-center text-sm font-semibold text-foreground shadow-sm">
              Customer Visits Your Website
            </div>
            <div className="h-6 w-0.5 border-l-2 border-dashed border-[#F35C02]" aria-hidden="true" />
            <div className="w-full max-w-xs rounded-2xl bg-[#102D19] px-5 py-3 text-center text-sm font-semibold text-white shadow-md">
              Opens AI Ordering Assistant
            </div>
            <div className="h-6 w-0.5 border-l-2 border-dashed border-[#F35C02]" aria-hidden="true" />

            {/* Branch 1: Chat or Speak */}
            <div className="grid w-full max-w-md grid-cols-2 gap-3">
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-primary/40 bg-primary/10 px-3 py-3 text-center text-xs font-bold text-[#102D19] sm:text-sm">
                <MessageSquare className="size-4 shrink-0 text-[#F35C02]" /> Chat to Order
              </div>
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-primary/40 bg-primary/10 px-3 py-3 text-center text-xs font-bold text-[#102D19] sm:text-sm">
                <Mic className="size-4 shrink-0 text-[#F35C02]" /> Speak to Order
              </div>
            </div>

            <div className="h-6 w-0.5 border-l-2 border-dashed border-[#F35C02]" aria-hidden="true" />
            <div className="w-full max-w-sm rounded-2xl border bg-card px-5 py-3 text-center text-sm font-semibold text-foreground shadow-sm">
              Explore Menu and Customise Order
            </div>
            <div className="h-6 w-0.5 border-l-2 border-dashed border-[#F35C02]" aria-hidden="true" />
            <div className="w-full max-w-xs rounded-2xl border border-[#F35C02]/40 bg-[#F35C02]/10 px-5 py-3 text-center text-sm font-semibold text-[#102D19]">
              AI Recommends Add-ons
            </div>
            <div className="h-6 w-0.5 border-l-2 border-dashed border-[#F35C02]" aria-hidden="true" />
            <div className="w-full max-w-xs rounded-2xl border bg-card px-5 py-3 text-center text-sm font-semibold text-foreground shadow-sm">
              Customer Reviews Order
            </div>
            <div className="h-6 w-0.5 border-l-2 border-dashed border-[#F35C02]" aria-hidden="true" />

            {/* Decision: Payment Preference */}
            <div className="rounded-full border-2 border-dashed border-[#F35C02] bg-[#102D19] px-6 py-2 text-xs font-bold uppercase tracking-wider text-white">
              Payment Preference
            </div>
            <div className="h-5 w-0.5 border-l-2 border-dashed border-[#F35C02]" aria-hidden="true" />

            {/* Branch 2: Online Payment or Pay at Pickup */}
            <div className="grid w-full max-w-md grid-cols-2 gap-3">
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3 py-3 text-center text-xs font-bold text-[#102D19] sm:text-sm">
                <CreditCard className="size-4 shrink-0 text-success" /> Online Payment
              </div>
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3 py-3 text-center text-xs font-bold text-[#102D19] sm:text-sm">
                <CheckCircle2 className="size-4 shrink-0 text-success" /> Pay at Pickup Confirmation
              </div>
            </div>

            <div className="h-6 w-0.5 border-l-2 border-dashed border-[#F35C02]" aria-hidden="true" />
            <div className="w-full max-w-xs rounded-2xl border bg-card px-5 py-3 text-center text-sm font-semibold text-foreground shadow-sm">
              Restaurant Notified
            </div>
            <div className="h-6 w-0.5 border-l-2 border-dashed border-[#F35C02]" aria-hidden="true" />
            <div className="inline-flex w-full max-w-sm items-center justify-center gap-2 rounded-2xl bg-[#F35C02] px-6 py-3.5 text-center text-sm font-bold text-white shadow-lg">
              <Printer className="size-4 shrink-0" /> Dashboard · Print Kitchen Ticket
            </div>
          </div>
        </div>

        {/* Section 06 — Chat or Talk */}
        <div className="mt-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              TWO WAYS TO ORDER. ONE INTELLIGENT ASSISTANT.
            </p>
            <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
              Some Customers Prefer Typing.
              <span className="block text-primary">Others Prefer Talking.</span>
            </h2>
            <p className="mt-3 text-sm text-muted-foreground sm:text-base">
              No Additional App. No Phone Call Required.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {/* Chat Phone */}
            <div className="flex flex-col justify-between rounded-[2rem] border bg-card p-6 shadow-sm sm:p-8">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <MessageSquare className="size-4 text-primary" /> Chat to Order
                </div>
                <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
                  {[
                    "Order through text conversations",
                    "Explore dishes at your own pace",
                    "Ask questions about menu items",
                    "Review and customise selections",
                    "Confirm orders through chat",
                    "Ideal for customers who prefer typing",
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Check className="size-3.5 text-success" /> {item}
                    </li>
                  ))}
                </ul>
                <div className="mt-5 rounded-2xl border bg-muted/40 p-4 text-xs">
                  <p className="text-foreground">“1× Paneer Butter Masala + 2× Garlic Naan”</p>
                  <p className="mt-1 font-semibold text-success">✓ Order confirmed in chat</p>
                </div>
              </div>
              <Button
                className="mt-6 w-full rounded-full"
                variant="outline"
                onClick={() => {
                  onSelectMode("chat");
                  document.getElementById("experience-chat")?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <MessageSquare className="size-4" /> Try Chat
              </Button>
            </div>

            {/* Voice Phone */}
            <div className="flex flex-col justify-between rounded-[2rem] border border-[#F35C02]/40 bg-[#102D19] p-6 text-white shadow-xl sm:p-8">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Mic className="size-4 text-[#F35C02]" /> Speak to Order
                </div>
                <ul className="mt-4 space-y-2 text-xs text-white/80">
                  {[
                    "Order using natural voice conversations",
                    "Speak directly through the website",
                    "Ask questions without typing",
                    "Make changes through conversation",
                    "Confirm orders verbally",
                    "Ideal for customers who prefer speaking",
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Check className="size-3.5 text-emerald-400" /> {item}
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex flex-col items-center rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
                  <div className="flex h-8 items-center gap-1" aria-hidden="true">
                    {WAVE_BARS.map((h, i) => (
                      <span
                        key={i}
                        className="w-1 rounded-full bg-[#F35C02]"
                        style={{
                          height: `${h}%`,
                          animation: `pulse ${1.0 + (i % 4) * 0.2}s ease-in-out ${i * 0.08}s infinite alternate`,
                        }}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-xs font-semibold text-emerald-300">
                    <Sparkles className="mr-1 inline size-3" /> Same confirmed food order
                  </p>
                </div>
              </div>
              <Button
                className="mt-6 w-full rounded-full bg-[#F35C02] text-white hover:bg-[#d95202]"
                onClick={() => {
                  onSelectMode("voice");
                  document.getElementById("experience-chat")?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <Mic className="size-4" /> Try Voice
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
