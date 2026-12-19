import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Globe,
  Headphones,
  MessageSquare,
  Mic,
  Monitor,
  PhoneCall,
  PhoneForwarded,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  ShoppingBag,
  X,
} from "lucide-react";
import {
  AutomationJourneySection,
  ExperienceAiSection,
} from "@/components/ai-phone-page/ai-phone-experience";
import {
  MenuIntelligenceSection,
  PersonalisationSection,
  UpsellingSection,
} from "@/components/ai-phone-page/ai-phone-tools";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";

const PROBLEM_ROWS = [
  ["Missed calls during peak hours", "AI answers incoming calls"],
  ["Customers waiting on hold", "Multiple conversations handled simultaneously"],
  ["Staff interrupted during service", "Staff stay focused on hospitality"],
  ["Manually writing down orders", "Orders captured digitally"],
  ["Missed upselling opportunities", "AI recommends relevant add-ons"],
  ["Chasing payment at the counter", "Optional SMS payment links"],
  ["Repeated menu enquiries", "AI answers from your menu"],
  ["Language barriers", "Multilingual AI assistance"],
] as const;

const PHONE_FEATURES = [
  { icon: PhoneCall, title: "Simultaneous Calls", text: "Handle multiple customer conversations during busy periods." },
  { icon: PhoneForwarded, title: "Keep Your Number", text: "Continue using the phone number your customers already recognise." },
  { icon: Globe, title: "Multilingual AI", text: "Choose from 12 language and accent options, including 4 English accents." },
  { icon: Mic, title: "Personalised Voice", text: "Customise your assistant's name, greeting and available voice." },
  { icon: ShoppingBag, title: "Pickup & Delivery", text: "Accept orders according to your configured fulfilment options." },
  { icon: SlidersHorizontal, title: "Order Customisation", text: "Capture quantities, variations, extras and special instructions." },
  { icon: MessageSquare, title: "Automated SMS", text: "Text customers their order summary, with a payment link when enabled." },
  { icon: CalendarClock, title: "Business Hours", text: "Configure trading hours, holiday closures and ordering availability." },
  { icon: Headphones, title: "Human Handover", text: "Transfer to staff where configured; otherwise a callback request is taken." },
  { icon: Printer, title: "Kitchen Tickets", text: "See confirmed orders on your tablet or computer and print tickets from the dashboard." },
  { icon: Monitor, title: "Live Dashboard", text: "Monitor orders, payments and customer requests centrally." },
  { icon: ShieldCheck, title: "Allergy Enquiries", text: "Follow restaurant-approved information and refer sensitive requests to staff." },
];

const PHONE_FAQS = [
  [
    "Can I keep my existing restaurant phone number?",
    "Yes. Forward your existing phone number to your 3onShift AI assistant so customers keep calling the number they already know, or select an available local number during setup.",
  ],
  [
    "Can the AI answer multiple calls simultaneously?",
    "Yes. 3onShift can handle multiple incoming conversations at the same time to reduce missed calls and hold times during peak service.",
  ],
  [
    "Will customers know they are speaking with AI?",
    "You can configure your greeting to introduce your AI assistant transparently and warmly as part of your restaurant's brand experience.",
  ],
  [
    "Can the AI understand different accents and languages?",
    "3onShift offers 12 language and accent options, including 4 English accents. Recognition can vary with background noise and line quality, and callers can ask for your staff.",
  ],
  [
    "What happens if the AI misunderstands an order?",
    "Before finishing the call, the AI reads back every item, quantity, modification and the total amount so the customer can confirm or correct anything.",
  ],
  [
    "Can customers customise their food orders?",
    "Yes. Guests can specify sizes, flavours, extras, removals (such as no onions) and special preparation notes configured on your menu.",
  ],
  [
    "How does the AI handle sold-out menu items?",
    "Mark an item sold out inside your dashboard and your AI immediately stops offering it, suggesting available alternatives instead.",
  ],
  [
    "Can I configure pickup and delivery orders?",
    "Yes. Enable pickup, delivery, or both, and restrict delivery to your configured suburbs/postcodes and trading hours.",
  ],
  [
    "Can customers pay when collecting their food?",
    "Yes, where your restaurant allows pay on pickup. Customers can receive an SMS payment link when enabled, so they can also pay before they arrive.",
  ],
  [
    "What happens if a customer doesn't complete payment?",
    "The confirmed order still appears on your dashboard with its payment status shown, so your team can decide how to handle it, for example by taking payment on pickup.",
  ],
  [
    "How does the order reach my kitchen?",
    "See confirmed orders on your tablet or computer and print kitchen tickets from the dashboard. The dashboard is standalone, so ask us to check your POS and printer compatibility.",
  ],
  [
    "Can a customer request to speak with a staff member?",
    "Calls can be transferred to your staff where you have configured it; otherwise the AI assistant takes a callback request for your team.",
  ],
  [
    "What happens if my internet connection goes down?",
    "Because AI calls are answered in the cloud, incoming calls continue to be answered and recorded securely in your dashboard until your device reconnects.",
  ],
  [
    "How many calling minutes are included in my subscription?",
    "Exact monthly calling minute allowances, SMS rates and overage policies are confirmed during your onboarding demo before going live.",
  ],
  [
    "Can I test my AI before making it live?",
    "Yes. You can place test calls and preview your AI's voice and menu responses inside your workspace before forwarding live customer traffic.",
  ],
] as const;

function HeroPhoneVideoCard() {
  return (
    <video
      className="mx-auto aspect-square w-full max-w-[520px] rounded-[2rem] border bg-sidebar object-contain shadow-2xl"
      src="/ai-phone-receptionist-demo.mp4"
      width={1080}
      height={1080}
      preload="metadata"
      playsInline
      controls
      aria-label="AI phone ordering demo video"
    />
  );
}

export function AiPhoneOrderingView({
  region: propRegion = DEFAULT_REGION,
}: {
  region?: RegionConfig;
}) {
  const region = useResolvedRegion(propRegion);
  const { starter, growth, complete } = region.plans;
  const starterDaily = `${region.currencySymbol}${((starter.amount * 12) / 365).toFixed(2)}`;

  const scrollToDemo = () => {
    document.getElementById("experience-ai")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <PublicLayout region={region}>
      {/* Section 01 — Hero */}
      <section className="mx-auto max-w-7xl px-5 pb-10 pt-10 sm:px-8 sm:pt-10 lg:px-10">
        <div className="grid items-center gap-12 lg:grid-cols-[1.08fr_0.92fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-primary shadow-sm">
              <PhoneCall className="size-3.5" /> AI PHONE ORDERING
            </p>
            <h1 className="mt-5 text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              Every Ring Is an Opportunity.
              <span className="block italic text-primary">Let AI Answer.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
              Turn incoming calls into confirmed food orders with your own AI restaurant assistant.
              3onShift answers calls, understands your menu, recommends add-ons, takes orders, sends
              payment links and delivers confirmed orders directly to your kitchen, automatically.{" "}
              <strong className="text-foreground">Even during your busiest hours.</strong>
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button size="lg" className="h-12 rounded-full px-7" onClick={scrollToDemo}>
                Try a Live AI Call <ArrowRight />
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-full px-7">
                <Link to={localizePath("/book", region)}>
                  Book a Free Demo <ArrowRight />
                </Link>
              </Button>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> 24/7 Call Answering
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> 0% Order Commission
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> Keep Your Existing Number
              </span>
            </div>
            <p className="mt-3 text-xs font-medium text-foreground">
              Starting from <strong>{starter.formatted}/month</strong>. No setup fee.
            </p>
          </div>
          <HeroPhoneVideoCard />
        </div>
      </section>

      {/* Section 02 — Value Highlights Strip */}
      <section className="mx-auto max-w-7xl px-5 pb-10 sm:px-8 lg:px-10">
        <div className="grid grid-cols-2 gap-6 rounded-3xl bg-[#102D19] px-6 py-8 text-center text-white shadow-lg md:grid-cols-4 sm:px-10">
          {[
            { value: "24/7", label: "AI Call Answering" },
            { value: "0%", label: "Order Commission" },
            { value: "12", label: "Language & Accent Options" },
            { value: starter.formatted, label: "Starting Monthly Price" },
          ].map((stat) => (
            <div key={stat.label}>
              <p className="font-display text-3xl font-semibold text-[#F35C02] sm:text-4xl">
                {stat.value}
              </p>
              <p className="mt-1 text-xs font-medium uppercase tracking-wider text-white/80">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 03 — The Problem */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                SOUND FAMILIAR?
              </p>
              <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
                It's Friday Night.
                <span className="block text-primary">And the Phone Won't Stop Ringing.</span>
              </h2>
              <p className="mt-4 text-base leading-7 text-muted-foreground">
                Your restaurant is full. The kitchen is busy. Your team is serving customers,
                packing takeaway orders and managing the evening rush. Then the phone rings. And
                rings again.
              </p>
              <p className="mt-3 text-sm font-semibold text-foreground">
                Every unanswered call could be a customer ordering somewhere else.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 overflow-hidden rounded-3xl border bg-card p-3 shadow-lg">
              <div className="overflow-hidden rounded-2xl">
                <img
                  src="/about-friday-rush.jpg"
                  alt="Busy restaurant dinner rush"
                  className="h-full min-h-[200px] w-full object-cover"
                />
              </div>
              <div className="flex flex-col justify-center rounded-2xl bg-[#102D19] p-5 text-white">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <span className="size-2 animate-pulse rounded-full bg-emerald-400" /> AI Active
                </span>
                <p className="mt-3 font-display text-xl font-semibold">3 calls answered</p>
                <p className="mt-1 text-xs text-white/75">
                  Orders taken simultaneously while your team serves seated guests.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-12 overflow-hidden rounded-3xl border bg-card shadow-sm">
            <div className="grid grid-cols-2 border-b text-xs font-bold uppercase tracking-wider">
              <div className="flex items-center gap-2 bg-muted/60 px-6 py-4 text-muted-foreground">
                <X className="size-4 text-destructive" /> Without 3onShift
              </div>
              <div className="flex items-center gap-2 bg-emerald-50/80 px-6 py-4 text-[#102D19]">
                <Check className="size-4 text-success" /> With 3onShift
              </div>
            </div>
            <div className="divide-y text-sm">
              {PROBLEM_ROWS.map(([without, withAi]) => (
                <div key={without} className="grid grid-cols-2">
                  <div className="flex items-center gap-2.5 bg-muted/25 px-6 py-3.5 text-muted-foreground">
                    <X className="size-4 shrink-0 text-destructive" /> {without}
                  </div>
                  <div className="flex items-center gap-2.5 bg-emerald-50/45 px-6 py-3.5 font-medium text-[#102D19]">
                    <Check className="size-4 shrink-0 text-success" /> {withAi}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 04 — Experience the AI */}
      <ExperienceAiSection region={region} />

      {/* Section 05 — Complete Automation Journey */}
      <AutomationJourneySection />

      {/* Section 06 — Menu Intelligence */}
      <MenuIntelligenceSection />

      {/* Section 07 — Intelligent Upselling */}
      <UpsellingSection region={region} />

      {/* Section 08 — Powerful Features */}
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            BUILT FOR BUSY RESTAURANTS
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            More Than Just Answering Calls.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
            Give your restaurant an intelligent phone ordering system designed around the way you
            operate.
          </p>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PHONE_FEATURES.map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-3xl border bg-card p-6 shadow-sm">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Section 09 — Personalisation */}
      <PersonalisationSection region={region} />

      {/* Section 10 — Getting Started */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto max-w-6xl px-5 text-center sm:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            SIMPLE ONBOARDING
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            Get Your AI on Shift <span className="text-primary">in Three Simple Steps.</span>
          </h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Upload Your Menu",
                text: "Add your restaurant details, menu, pricing and trading hours.",
              },
              {
                step: "02",
                title: "Personalise Your AI",
                text: "Configure your greeting, voice, ordering rules and payment preferences.",
              },
              {
                step: "03",
                title: "Connect & Go Live",
                text: "Connect your phone number, test your AI and start accepting orders.",
              },
            ].map((s) => (
              <div key={s.step} className="rounded-3xl border bg-background p-6 text-left shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">{s.step}</p>
                <h3 className="mt-2 text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm font-medium text-muted-foreground">
            No technical expertise required — with full human support from us.
          </p>
          <Button asChild size="lg" className="mt-5 rounded-full px-8">
            <Link to={localizePath("/book", region)}>
              Book a Free Demo <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* Section 11 — Starter-Focused Pricing */}
      <section className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            SIMPLE &amp; TRANSPARENT PRICING
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            Your AI Phone Assistant.
            <span className="block text-primary">From Around {starterDaily} a Day.</span>
          </h2>
        </div>

        <div className="mt-10 grid items-stretch gap-6 md:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-3xl bg-[#102D19] p-8 text-white shadow-xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[#F35C02]">Starter Plan</p>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-5xl font-semibold">{starter.formatted}</span>
              <span className="text-sm text-white/70">/ month · {region.taxLabel}</span>
            </div>
            <ul className="mt-6 space-y-2.5 text-sm text-white/90">
              {[
                "AI phone answering and ordering",
                "Menu management",
                "Automated order confirmations",
                "SMS payment links",
                "Kitchen order notifications",
                "0% order commission",
                `${region.currencySymbol}0 setup fee`,
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <Check className="size-4 shrink-0 text-emerald-400" /> {item}
                </li>
              ))}
            </ul>
            <Button asChild size="lg" className="mt-8 w-full rounded-full bg-[#F35C02] hover:bg-[#d95202]">
              <Link to={localizePath("/book", region)}>
                Book a Free Demo <ArrowRight />
              </Link>
            </Button>
          </div>

          <div className="flex flex-col justify-between gap-4">
            <div className="rounded-3xl border bg-card p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">Growth</p>
              <p className="mt-1 font-display text-3xl font-semibold">{growth.formatted}/mo</p>
              <p className="mt-2 text-sm text-muted-foreground">Add AI Website Ordering</p>
              <Link
                to={localizePath("/solutions/website-widget", region)}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                Explore Growth <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="rounded-3xl border bg-card p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">Complete</p>
              <p className="mt-1 font-display text-3xl font-semibold">{complete.formatted}/mo</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Add AI Website Ordering and Table Booking
              </p>
              <Link
                to={localizePath("/solutions/table-reservations", region)}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                Explore Complete <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </div>
        <p className="mt-5 text-center text-xs text-muted-foreground">
          Call allowances, SMS charges, payment processing fees and subscription conditions are
          confirmed during onboarding before going live.
        </p>
      </section>

      {/* Section 12 — Phone Ordering FAQs */}
      <section className="mx-auto max-w-4xl px-5 pb-12 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">FAQs</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
            Everything You Want to Know Before Your First AI Call.
          </h2>
        </div>
        <div className="mt-10 divide-y border-y">
          {PHONE_FAQS.map(([q, a], idx) => (
            <details key={q} open={idx === 0} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-foreground">
                {q}
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border text-base transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-2.5 pr-8 text-sm leading-6 text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Section 13 — Final CTA */}
      <section className="px-5 pb-14 sm:px-8 lg:px-10">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#F35C02] px-6 py-10 text-center text-white sm:px-12 sm:py-16">
          <div className="dot-grid absolute inset-0 opacity-15" />
          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/90">
              YOUR NEXT CUSTOMER COULD BE CALLING RIGHT NOW.
            </p>
            <h2 className="mx-auto mt-4 max-w-3xl text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              Let AI Answer.
              <span className="block italic">Let Your Business Grow.</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-white/90">
              Give every caller the opportunity to become a customer, even when your restaurant is
              at its busiest. One AI. One Phone Number. More Opportunities.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button
                size="lg"
                onClick={scrollToDemo}
                className="h-12 rounded-full bg-[#102D19] px-8 text-white hover:bg-[#102D19]/90"
              >
                Try a Live AI Call <ArrowRight />
              </Button>
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-white px-8 text-[#102D19] hover:bg-white/90"
              >
                <Link to={localizePath("/book", region)}>Book a Free Demo</Link>
              </Button>
            </div>
            <p className="mt-6 text-xs font-semibold text-white/95">
              ✓ From {starter.formatted}/month &nbsp; ✓ Zero Commission &nbsp; ✓ No Setup Fee
            </p>
          </div>
        </div>
      </section>

      {/* Sticky Try AI Live Pill */}
      <button
        type="button"
        onClick={scrollToDemo}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#F35C02] px-5 py-3 text-xs font-bold text-white shadow-2xl transition-transform hover:scale-105 hover:bg-[#d95202]"
      >
        <Mic className="size-4" /> Try AI Live
      </button>
    </PublicLayout>
  );
}
