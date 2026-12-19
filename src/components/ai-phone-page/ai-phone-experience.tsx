import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  CreditCard,
  FileText,
  MessageSquare,
  Minus,
  Pause,
  PhoneCall,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhoneDemoCard } from "@/components/phone-demo-card";
import type { RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

const SAMPLE_MENU = [
  { id: "margherita", name: "Large Margherita Pizza", price: 18, note: "Woodfired, fresh basil" },
  { id: "pepperoni", name: "Large Pepperoni Pizza", price: 21, note: "Double mozzarella" },
  { id: "garlic-bread", name: "Garlic Bread", price: 6, note: "AI recommended add-on" },
  { id: "drink", name: "1.25L Soft Drink", price: 5, note: "Chilled bottle" },
];

export function ExperienceAiSection({ region: _region }: { region: RegionConfig }) {
  return (
    <section
      id="experience-ai"
      className="mx-auto max-w-7xl scroll-mt-20 px-5 py-12 sm:px-8 lg:px-10"
    >
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          EXPERIENCE IT YOURSELF
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Hungry? Go Ahead.
          <span className="block text-primary">Place an Order With Our AI.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          Call our demo number directly to experience the AI receptionist. Ask about the menu,
          customise your meal, request recommendations or try a sample order.
        </p>
      </div>

      <div className="mx-auto mt-10 max-w-4xl">
        <PhoneDemoCard />
      </div>
    </section>
  );
}

const JOURNEY_STEPS = [
  {
    num: "01",
    icon: PhoneCall,
    title: "Customer Calls",
    text: "Your customer calls your existing restaurant number. Your AI assistant answers with your customised business greeting.",
    previewTitle: "Incoming Call Answered",
    previewBody: "“Welcome to Bella Roma — how can I help with your order tonight?”",
  },
  {
    num: "02",
    icon: MessageSquare,
    title: "AI Takes the Order",
    text: "The AI understands your menu, answers questions, captures selections and recommends relevant specials and add-ons.",
    previewTitle: "Order Built + Upsell Offered",
    previewBody: "2 × Large Margherita ($36) + 1 × Garlic Bread ($6) · Note: No onions",
  },
  {
    num: "03",
    icon: CheckCircle2,
    title: "Order Confirmation",
    text: "The AI reads back the complete order, confirms the total amount and verifies the customer's details before ending the call.",
    previewTitle: "Verified Read-Back",
    previewBody: "“Total is $42.00 for pickup in ~20 mins. Shall I confirm that?” — “Yes!”",
  },
  {
    num: "04",
    icon: FileText,
    title: "SMS Order Summary",
    text: "The customer can receive an SMS with their itemised order summary and reference number, plus a payment link when you have enabled it.",
    previewTitle: "SMS Sent · Ref #1045",
    previewBody: "“Bella Roma #1045: 2× Margherita, 1× Garlic Bread ($42). Pay: 3onshift.com/pay”",
  },
  {
    num: "05",
    icon: CreditCard,
    title: "Payment or Pickup Confirmation",
    text: "Customers pay online or confirm their order for payment upon pickup, depending on your restaurant's preferences.",
    previewTitle: "Payment Branch Complete",
    previewBody: "Paid through the SMS link, or pay on pickup where the restaurant allows it",
  },
  {
    num: "06",
    icon: Printer,
    title: "Straight to Your Kitchen",
    text: "See confirmed orders on your tablet or computer and print kitchen tickets from the dashboard.",
    previewTitle: "Kitchen Ticket #1045 on the Dashboard",
    previewBody: "Shown on the restaurant tablet or computer, ready to print from the dashboard.",
  },
];

export function AutomationJourneySection() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setActive((prev) => (prev + 1) % JOURNEY_STEPS.length);
    }, 3000);
    return () => window.clearInterval(id);
  }, [paused]);

  const current = JOURNEY_STEPS[active] ?? JOURNEY_STEPS[0]!;

  return (
    <section className="border-y bg-card/50 py-12">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">HOW IT WORKS</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            From the First Ring
            <span className="block text-primary">to the Kitchen.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
            One phone call. One intelligent assistant. A complete ordering process, automated from
            start to finish.
          </p>

          <div className="mt-6 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-full border bg-card px-4 py-1.5 text-xs font-semibold hover:bg-muted"
            >
              {paused ? <Play className="size-3.5 text-primary" /> : <Pause className="size-3.5 text-primary" />}
              {paused ? "Play" : "Pause"}
            </button>
            <button
              type="button"
              onClick={() => {
                setActive(0);
                setPaused(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border bg-card px-4 py-1.5 text-xs font-semibold hover:bg-muted"
            >
              <RotateCcw className="size-3.5 text-primary" /> Replay
            </button>
          </div>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {JOURNEY_STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isActive = idx === active;
            const isDone = idx < active;
            return (
              <button
                key={step.num}
                type="button"
                onClick={() => {
                  setActive(idx);
                  setPaused(true);
                }}
                className={cn(
                  "rounded-3xl border p-6 text-left transition-all",
                  isActive
                    ? "border-[#F35C02] bg-[#102D19] text-white shadow-xl"
                    : isDone
                      ? "border-emerald-200 bg-emerald-50/50 text-foreground"
                      : "bg-card text-foreground hover:border-primary/40",
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "flex size-10 items-center justify-center rounded-xl",
                      isActive
                        ? "bg-[#F35C02] text-white"
                        : isDone
                          ? "bg-success/15 text-success"
                          : "bg-primary/10 text-primary",
                    )}
                  >
                    {isDone ? <Check className="size-5" /> : <Icon className="size-5" />}
                  </span>
                  <span
                    className={cn(
                      "text-xs font-bold tracking-wider",
                      isActive ? "text-[#F35C02]" : "text-muted-foreground",
                    )}
                  >
                    STEP {step.num}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p
                  className={cn(
                    "mt-2 text-xs leading-5",
                    isActive ? "text-white/80" : "text-muted-foreground",
                  )}
                >
                  {step.text}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Step Live Preview Bar */}
        <div className="mt-8 rounded-3xl border border-[#F35C02]/30 bg-card p-6 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Step {current.num} · {current.previewTitle}
            </p>
            <p className="mt-1 text-sm font-medium text-foreground">{current.previewBody}</p>
          </div>
          <p className="mt-4 shrink-0 text-xs font-semibold text-muted-foreground sm:mt-0">
            No handwritten orders. Less disruption to your team.
          </p>
        </div>
      </div>
    </section>
  );
}
