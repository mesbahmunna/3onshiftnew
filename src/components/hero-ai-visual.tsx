import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, MessageSquare, PhoneCall } from "lucide-react";
import type { RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

type ServiceKey = "phone" | "chat" | "booking";

const WAVE_HEIGHTS = [32, 64, 92, 52, 100, 74, 42, 86, 58, 36];

export function HeroAiAssistantVisual({ region }: { region: RegionConfig }) {
  const [active, setActive] = useState<ServiceKey>("phone");
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const order: ServiceKey[] = ["phone", "chat", "booking"];
    const id = window.setInterval(() => {
      setActive((prev) => order[(order.indexOf(prev) + 1) % order.length]!);
    }, 3500);
    return () => window.clearInterval(id);
  }, [paused]);

  const services: {
    key: ServiceKey;
    label: string;
    icon: typeof PhoneCall;
    status: string;
    prompt: string;
    reply: string;
    outcome: string;
  }[] = [
    {
      key: "phone",
      label: "AI Phone Ordering",
      icon: PhoneCall,
      status: "Answering incoming call…",
      prompt: `“Hi, can I order 2 Margherita pizzas for ${region.pickupWord} at 7pm?”`,
      reply: `“Of course! 2 Woodfired Margheritas for ${region.pickupWord} at 7:00 PM is ${region.currencySymbol}44. Sending your SMS pay link now.”`,
      outcome: "Paid via SMS · Kitchen slip printed",
    },
    {
      key: "chat",
      label: "AI Website Ordering",
      icon: MessageSquare,
      status: "Website chat active…",
      prompt: `“Do you deliver to ${region.samplePostal}? Looking for 1 Pad Thai & 2 Spring Rolls.”`,
      reply: `“Yes, ${region.samplePostal} is in our delivery zone! Total is ${region.currencySymbol}36 (~30 mins). Tap below to pay.”`,
      outcome: "Order confirmed · Sent to kitchen board",
    },
    {
      key: "booking",
      label: "AI Table Booking",
      icon: CalendarDays,
      status: "Checking live table capacity…",
      prompt: "“Table for 4 this Friday at 7:30 PM please.”",
      reply: "“Friday at 7:30 PM for 4 guests is available! Your table is booked and calendar invite sent.”",
      outcome: "Table reserved · Calendar invite sent",
    },
  ];

  const current = services.find((s) => s.key === active) ?? services[0]!;

  return (
    <div
      className="relative mx-auto w-full max-w-[520px] rounded-[2rem] border border-white/10 bg-[#102D19] p-6 text-white shadow-2xl sm:p-8"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Central AI Hub + Animated Voice Waveform */}
      <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-white/5 px-5 py-5 text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/90">
          <span className="size-2 animate-pulse rounded-full bg-[#F35C02]" />
          One AI Assistant · {current.status}
        </div>

        {/* Animated Waveform */}
        <div className="mt-4 flex h-12 items-center justify-center gap-1.5" aria-hidden="true">
          {WAVE_HEIGHTS.map((h, i) => (
            <span
              key={i}
              className="w-1.5 rounded-full bg-[#F35C02] transition-all duration-300"
              style={{
                height: `${h}%`,
                animation: `pulse ${1.1 + (i % 4) * 0.2}s ease-in-out ${i * 0.08}s infinite alternate`,
              }}
            />
          ))}
        </div>

        <p className="mt-2 text-xs font-medium text-white/70">
          One AI. Three Tasks. Always on Shift.
        </p>
      </div>

      {/* Three Connected Service Nodes */}
      <div className="mt-4 grid grid-cols-3 gap-2.5">
        {services.map((svc) => {
          const Icon = svc.icon;
          const isActive = svc.key === active;
          return (
            <button
              key={svc.key}
              type="button"
              onClick={() => {
                setActive(svc.key);
                setPaused(true);
              }}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-center transition-all",
                isActive
                  ? "border-[#F35C02] bg-[#F35C02] text-white shadow-lg"
                  : "border-white/10 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span className="text-[11px] font-semibold leading-tight">{svc.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Service Demonstration Card */}
      <div className="mt-4 space-y-2.5 rounded-2xl border border-white/10 bg-black/25 p-4 text-xs">
        <div className="rounded-xl bg-white/10 p-3 text-white/90">{current.prompt}</div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-white/85">
          {current.reply}
        </div>
        <div className="flex items-center gap-2 pt-1 text-[11px] font-semibold text-[#F35C02]">
          <CheckCircle2 className="size-3.5 shrink-0" />
          <span>{current.outcome}</span>
        </div>
      </div>
    </div>
  );
}
