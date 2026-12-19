import { demoWidgetSrc } from "@/lib/marketing-demo";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Globe,
  Handshake,
  Headphones,
  MessageSquare,
  Mic,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { EnquiryType } from "@/lib/contact.functions";
import { REGIONS, localizePath, type RegionCode, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

const REGION_FLAGS: Record<RegionCode, string> = {
  au: "🇦🇺",
  nz: "🇳🇿",
  in: "🇮🇳",
  us: "🇺🇸",
  uk: "🇬🇧",
  ca: "🇨🇦",
};

const LIVE_DEMO_WIDGET_SRC = demoWidgetSrc("talk");

export function ContactHeroSection({
  onScrollToDemo,
  onScrollToForm,
}: {
  onScrollToDemo: () => void;
  onScrollToForm: () => void;
}) {
  return (
    <section className="relative overflow-hidden border-b bg-background py-10 sm:py-14 lg:py-16">
      <div className="relative mx-auto max-w-4xl px-5 text-center sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">CONTACT US</p>
        <h1 className="mt-4 text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.6px] text-[#102D19] sm:text-5xl lg:text-6xl">
          Let&apos;s Talk About <span className="italic text-primary">Your Restaurant.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
          Whether you&apos;re exploring AI for the first time, looking to automate your restaurant
          or need assistance with your existing account, we&apos;d love to hear from you.
        </p>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
          Tell us about your business, your challenges and what you&apos;re looking to achieve. Our
          team will help you find the right solution.
        </p>
        <p className="mt-4 text-sm font-semibold text-[#102D19]">
          Wherever you are in the world, let&apos;s start a conversation.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            size="lg"
            onClick={onScrollToDemo}
            className="rounded-full bg-primary px-7 text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            Book a Free Demo <CalendarDays className="size-4" />
          </Button>
          <Button
            type="button"
            size="lg"
            variant="outline"
            onClick={onScrollToForm}
            className="rounded-full border-[#102D19]/20 px-7 text-[#102D19] hover:border-primary/40 hover:bg-card"
          >
            Send Us a Message <ArrowDown className="size-4" />
          </Button>
        </div>
      </div>
    </section>
  );
}

export function HowCanWeHelpSection({
  onSelectEnquiry,
  onScrollToDemo,
}: {
  onSelectEnquiry: (type: EnquiryType) => void;
  onScrollToDemo: () => void;
}) {
  const cards = [
    {
      icon: MessageSquare,
      title: "Sales Enquiries",
      body: "Interested in 3onShift? Speak with our team about features, pricing and how AI can support your restaurant.",
      cta: "Talk to Sales",
      action: () => onSelectEnquiry("Sales & Pricing"),
    },
    {
      icon: Mic,
      title: "Book a Free Demo",
      body: "Experience our AI assistant in action and discover how phone ordering, website ordering and table bookings can work for your business.",
      cta: "Schedule a Demo",
      action: onScrollToDemo,
    },
    {
      icon: Headphones,
      title: "Customer Support",
      body: "Already using 3onShift? Get assistance with your account, menu, orders, bookings, payments or technical issues.",
      cta: "Get Support",
      action: () => onSelectEnquiry("Technical Support"),
    },
    {
      icon: Handshake,
      title: "Enterprise & Partnerships",
      body: "Managing multiple locations, operating a franchise or interested in partnering with 3onShift? Let's explore the possibilities.",
      cta: "Connect With Us",
      action: () => onSelectEnquiry("Partnerships & Collaboration"),
    },
  ];

  return (
    <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14 lg:px-10">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-semibold tracking-[-0.6px] text-[#102D19] sm:text-4xl">
          You&apos;re in the Right Place.
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground sm:text-base">
          Choose the option that best describes how we can help.
        </p>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={card.action}
              className="group flex h-full flex-col rounded-3xl border bg-card p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
            >
              <span className="flex size-11 items-center justify-center rounded-2xl border border-primary/20 bg-primary/8 text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="mt-5 font-sans text-lg font-semibold text-[#102D19]">{card.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{card.body}</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary group-hover:gap-2.5 transition-all">
                {card.cta} <ArrowRight className="size-4" />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function GlobalPresenceSection({ region }: { region: RegionConfig }) {
  const markets = [
    { name: "Australia", label: "Melbourne (Origin)", x: 830, y: 270, home: true },
    { name: "New Zealand", label: "Auckland", x: 920, y: 315, home: false },
    { name: "India", label: "Mumbai", x: 655, y: 175, home: false },
    { name: "United Kingdom", label: "London", x: 465, y: 95, home: false },
    { name: "United States", label: "New York", x: 245, y: 125, home: false },
    { name: "Canada", label: "Toronto", x: 225, y: 92, home: false },
  ];

  return (
    <section className="relative overflow-hidden bg-[#102D19] py-12 text-white sm:py-14">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="grid items-center gap-12 lg:grid-cols-[0.95fr_1.05fr]">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F35C02]">
              AUSTRALIAN ROOTS. GLOBAL AMBITION.
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.6px] text-white sm:text-4xl lg:text-5xl">
              Born in Australia.
              <br />
              <span className="italic text-[#F35C02]">Making Noise Globally.</span>
            </h2>
            <p className="mt-5 text-sm leading-7 text-white/80 sm:text-base">
              Whether you&apos;re running a neighbourhood café in Melbourne, a bustling restaurant
              in London, a family-owned takeaway in Mumbai or a food truck in New York, we&apos;d
              love to hear your story.
            </p>
            <p className="mt-3 text-sm font-medium text-white/90 sm:text-base">
              Different cuisines. Different cultures. Different time zones.
              <br />
              One shared passion for hospitality.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                asChild
                size="lg"
                className="rounded-full bg-[#F35C02] px-7 text-white hover:bg-[#e05200]"
              >
                <Link to={localizePath("/about", region)}>
                  Discover Our Story <ArrowRight className="size-4" />
                </Link>
              </Button>

              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10"
                  >
                    <Globe className="size-4 text-[#F35C02]" />
                    <span>
                      {REGION_FLAGS[region.code]} {region.name} ({region.currency})
                    </span>
                    <ChevronDown className="size-4 opacity-70" />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-72 rounded-2xl p-2">
                  <p className="px-3 pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Local pricing &amp; availability
                  </p>
                  <div className="space-y-1">
                    {REGIONS.map((item) => (
                      <Link
                        key={item.code}
                        to={localizePath("/contact", item)}
                        className={cn(
                          "flex items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors hover:bg-muted",
                          item.code === region.code && "bg-primary/10 font-semibold text-primary",
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <span>{REGION_FLAGS[item.code]}</span>
                          <span>{item.name}</span>
                        </span>
                        <span className="text-xs text-muted-foreground">{item.currency}</span>
                      </Link>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* Animated stylized world connectivity map */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
            <svg
              viewBox="0 0 1000 390"
              className="w-full"
              role="img"
              aria-label="Global connectivity map radiating from Australia to operating markets"
            >
              {/* Simplified continent silhouettes */}
              <g fill="rgba(255,255,255,0.08)">
                {/* North America */}
                <path d="M90 55 L260 40 L315 95 L265 160 L215 170 L185 215 L145 190 L125 130 L75 95 Z" />
                {/* South America */}
                <path d="M235 210 L295 225 L325 280 L280 355 L245 340 L225 275 Z" />
                {/* Europe */}
                <path d="M430 55 L555 50 L575 110 L515 135 L445 125 L425 90 Z" />
                {/* Africa */}
                <path d="M445 145 L545 145 L585 215 L545 315 L485 315 L465 245 L430 195 Z" />
                {/* Asia */}
                <path d="M565 55 L825 55 L865 125 L790 195 L670 205 L615 160 L565 125 Z" />
                {/* Australia highlighted in subtle orange fill */}
                <path
                  d="M760 235 L875 228 L905 285 L845 322 L770 302 L748 265 Z"
                  fill="#F35C02"
                  fillOpacity="0.9"
                />
                {/* New Zealand */}
                <path d="M915 300 L938 298 L932 328 L912 326 Z" fill="rgba(255,255,255,0.35)" />
              </g>

              {/* Connection arcs extending from Australia */}
              <g fill="none" stroke="#F35C02" strokeWidth="1.6" strokeOpacity="0.65">
                {markets
                  .filter((m) => !m.home)
                  .map((m) => (
                    <path
                      key={m.name}
                      d={`M830 270 Q ${(830 + m.x) / 2} ${Math.min(270, m.y) - 65} ${m.x} ${m.y}`}
                      strokeDasharray="6 6"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        from="24"
                        to="0"
                        dur="2.8s"
                        repeatCount="indefinite"
                      />
                    </path>
                  ))}
              </g>

              {/* Market markers */}
              {markets.map((m) => (
                <g key={m.name}>
                  <circle
                    cx={m.x}
                    cy={m.y}
                    r={m.home ? 13 : 9}
                    fill="#F35C02"
                    fillOpacity={m.home ? 0.35 : 0.2}
                  >
                    <animate
                      attributeName="r"
                      values={m.home ? "10;20;10" : "7;14;7"}
                      dur={m.home ? "2.2s" : "3.2s"}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="fill-opacity"
                      values="0.45;0.05;0.45"
                      dur={m.home ? "2.2s" : "3.2s"}
                      repeatCount="indefinite"
                    />
                  </circle>
                  <circle cx={m.x} cy={m.y} r={m.home ? 6 : 4.2} fill="#F35C02" />
                  <text
                    x={m.x}
                    y={m.home ? m.y + 24 : m.y - 12}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="12"
                    fontWeight="600"
                    opacity="0.92"
                  >
                    {m.name}
                  </text>
                </g>
              ))}
            </svg>

            <p className="mt-4 text-center text-xs text-white/60">
              Built in Australia. Serving restaurants worldwide across 6 confirmed markets.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

const QUICK_FAQS = [
  {
    q: "Can I try 3onShift before subscribing?",
    a: "Yes. Explore our interactive product demonstrations or schedule a personalised demonstration with our team.",
  },
  {
    q: "Which subscription is right for my restaurant?",
    a: "Our Starter, Growth and Complete plans support different levels of restaurant automation. Our team can help you identify the most suitable option.",
  },
  {
    q: "Can I use 3onShift with my existing phone number and website?",
    a: "Existing phone numbers can be connected through supported call forwarding, and our website tools can be added to compatible websites. The dashboard is standalone, so ask us to check your POS and hardware compatibility.",
  },
  {
    q: "Do you support restaurants outside Australia?",
    a: "3onShift is being developed for international hospitality businesses. Select your country to check local service availability and pricing, or contact our team for assistance.",
  },
  {
    q: "How do I get technical support?",
    a: "Select Technical Support in the enquiry form and include your registered email address, restaurant name and a description of the issue.",
  },
  {
    q: "Can you support multiple restaurant locations?",
    a: "Yes, we welcome enquiries from restaurant groups and franchises. Contact our team to discuss your locations, operational requirements and pricing options.",
  },
];

export function QuickAnswersSection({ region }: { region: RegionConfig }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14 lg:px-10">
      <div className="text-center">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">QUICK ANSWERS</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.6px] text-[#102D19] sm:text-4xl">
          Before You Get in Touch
        </h2>
      </div>

      <div className="mt-10 divide-y rounded-3xl border bg-card shadow-sm">
        {QUICK_FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
                aria-expanded={isOpen}
              >
                <span className="font-sans text-sm font-semibold text-[#102D19] sm:text-base">
                  {item.q}
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 text-primary transition-transform duration-200",
                    isOpen && "rotate-180",
                  )}
                />
              </button>
              {isOpen && (
                <div className="px-6 pb-5 text-sm leading-6 text-muted-foreground">{item.a}</div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-8 text-center">
        <Button asChild variant="outline" size="lg" className="rounded-full px-7">
          <Link to={localizePath("/faq", region)}>
            Explore All FAQs <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>
    </section>
  );
}

export function ContactFinalCtaSection({
  region,
  onScrollToDemo,
}: {
  region: RegionConfig;
  onScrollToDemo: () => void;
}) {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-12 sm:px-8 lg:px-10">
      <div className="rounded-[2.25rem] bg-[#F35C02] px-7 py-12 text-center text-white shadow-lg sm:px-12 sm:py-12">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/85">
          LET&apos;S GET STARTED
        </p>
        <h2 className="mx-auto mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.6px] text-white sm:text-4xl lg:text-5xl">
          Your Next Shift Could Be Smarter.
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-white/90 sm:text-base">
          Discover how one AI assistant can handle your phone orders, website orders and table
          bookings while your team focuses on delivering exceptional hospitality.
        </p>
        <p className="mt-3 text-sm font-semibold text-white">
          One AI. Three Tasks. Always on Shift.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            size="lg"
            onClick={onScrollToDemo}
            className="rounded-full bg-[#102D19] px-7 text-white hover:bg-[#102D19]/90"
          >
            Book a Free Demo <CalendarDays className="size-4" />
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="rounded-full border-white/40 bg-white/10 px-7 text-white hover:bg-white/20 hover:text-white"
          >
            <Link to={localizePath("/pricing", region)}>
              Explore Pricing <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

export function FloatingAiAssistant({
  region,
  onScrollToDemo,
  onSelectEnquiry,
}: {
  region: RegionConfig;
  onScrollToDemo: () => void;
  onSelectEnquiry: (type: EnquiryType) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div className="flex h-[540px] w-[min(390px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-3xl border bg-card shadow-2xl">
          <div className="flex items-center justify-between bg-[#102D19] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-full bg-[#F35C02]">
                <Sparkles className="size-4 text-white" />
              </span>
              <div>
                <p className="text-sm font-semibold leading-tight">Talk to 3onShift AI</p>
                <p className="text-[11px] text-white/70">Live interactive assistant</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
              aria-label="Close AI assistant"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 border-b bg-muted/40 px-3 py-2">
            <Link
              to={localizePath("/pricing", region)}
              className="rounded-full border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/40"
            >
              Compare Plans
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onScrollToDemo();
              }}
              className="rounded-full border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/40"
            >
              Book a Demo
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSelectEnquiry("General Enquiry");
              }}
              className="rounded-full border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/40"
            >
              Request Human Help
            </button>
          </div>

          <p role="note" className="border-b bg-primary/5 px-3 py-2 text-[11px] leading-4 text-foreground">
            Live sample for a demo restaurant. What you submit is saved as a sample record and a
            confirmation SMS may be sent to details you enter, so don’t share personal or payment
            details. Voice needs your microphone; you can switch to chat instead.
          </p>
          <iframe
            src={LIVE_DEMO_WIDGET_SRC}
            title="Talk to 3onShift AI Assistant"
            allow="microphone"
            className="w-full flex-1 border-0 bg-background"
          />
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2.5 rounded-full bg-[#102D19] px-5 py-3.5 text-sm font-semibold text-white shadow-xl ring-2 ring-[#F35C02]/40 transition-transform hover:scale-[1.03] hover:bg-[#102D19]/95"
      >
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F35C02] opacity-75" />
          <span className="relative inline-flex size-2.5 rounded-full bg-[#F35C02]" />
        </span>
        {open ? "Close AI Assistant" : "Talk to 3onShift AI"}
      </button>
    </div>
  );
}
