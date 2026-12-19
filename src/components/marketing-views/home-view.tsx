import { useId, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, Check, ChevronRight, Coffee, Croissant, Globe, MessageSquare, PhoneCall, PhoneMissed, Play, ShoppingBag, Truck, UtensilsCrossed, Wine } from "lucide-react";
import { FeaturesSection } from "@/components/homepage-sections";
import { KitchenTicket, type TicketOrder } from "@/components/kitchen-ticket";
import { PricingSection } from "@/components/pricing-section";
import { PublicLayout } from "@/components/public-layout";
import { RestaurantFlowSection } from "@/components/restaurant-flow";
import { ServiceComparisonSection } from "@/components/service-comparison";
import { SolutionFeaturedVisual } from "@/components/solution-featured-visuals";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { getHomepagePriorityFaqs } from "@/lib/faq-data";
import type { SolutionSlug } from "@/lib/marketing-data";
import type { DemoMode } from "@/lib/marketing-demo";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";

function HeroVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoId = useId();
  const [isPlaying, setIsPlaying] = useState(false);
  const [playError, setPlayError] = useState(false);

  async function playVideo() {
    if (!videoRef.current) return;
    setPlayError(false);
    try {
      await videoRef.current.play();
    } catch {
      setPlayError(true);
    }
  }

  return (
    <div className="relative mx-auto w-full max-w-[500px]">
      <div className="relative">
        <video
          ref={videoRef}
          id={videoId}
          className="aspect-square w-full rounded-[2rem] border bg-sidebar object-cover shadow-2xl"
          src="/ai-phone-receptionist-demo.mp4"
          poster="/hero-assistant.webp"
          width={1080}
          height={1080}
          preload="none"
          playsInline
          controls
          onPlay={() => { setIsPlaying(true); setPlayError(false); }}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          aria-label="3onShift introduction video"
        />
        {!isPlaying && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Button
              type="button"
              size="lg"
              className="pointer-events-auto gap-2.5 rounded-full px-7 shadow-xl"
              aria-controls={videoId}
              onClick={() => void playVideo()}
            >
              <Play className="size-5" aria-hidden="true" /> How it works
            </Button>
          </div>
        )}
      </div>
      {playError && <p role="alert" className="mt-3 text-sm text-destructive">The video could not start. Please try the video controls or reload the page.</p>}
    </div>
  );
}

const SAMPLE_TICKET: TicketOrder = {
  order_number: "SAMPLE-0001",
  order_type: "pickup",
  requested_at: "2026-01-16T08:20:00Z",
  customer_name: "Sample Guest",
  customer_phone: "Sample only",
  delivery_address: null,
  delivery_suburb: null,
  delivery_postcode: null,
  notes: "",
  created_at: "2026-01-16T08:00:00Z",
  source: "ai",
  items: [
    { id: "sample-1", quantity: 2, name: "Margherita Pizza", options: [{ name: "Large" }], notes: "" },
    { id: "sample-2", quantity: 1, name: "Garlic Bread", options: [], notes: "No butter on top" },
  ],
};

const SOLUTION_ICONS: Record<SolutionSlug, typeof PhoneCall> = {
  "ai-phone-receptionist": PhoneCall,
  "website-widget": Globe,
  "table-reservations": CalendarDays,
};

/** "From $99/month per location, Ex GST" in Australia; other countries use their own price and tax note. */
export function starterPriceLine(region: RegionConfig): string {
  const taxNote = region.taxLabel.replace(/^per venue\s*(\/\s*mo)?/i, "").trim();
  return `From ${region.plans.starter.shortFormatted}/month per location${taxNote ? `, ${taxNote}` : ""}`;
}

const PAIN_POINTS = [
  {
    icon: PhoneMissed,
    title: "Missed calls",
    text: "The phone rings while every hand is busy, and the caller gives up.",
  },
  {
    icon: MessageSquare,
    title: "Online orders",
    text: "Website visitors want to order now, not wait for someone to reply.",
  },
  {
    icon: CalendarDays,
    title: "Table bookings",
    text: "Booking requests arrive mid-service, when nobody can check the book.",
  },
] as const;

export function HomeView({ region: propRegion = DEFAULT_REGION }: { region?: RegionConfig }) {
  const region = useResolvedRegion(propRegion);

  const services: readonly {
    slug: SolutionSlug;
    demoMode: DemoMode;
    badge: string;
    title: string;
    description: string;
    bullets: readonly string[];
    tryLabel: string;
    exploreLabel: string;
  }[] = [
    {
      slug: "ai-phone-receptionist",
      demoMode: "phone",
      badge: "01 — AI Phone Ordering",
      title: "Don’t Let a Busy Phone Cost You an Order.",
      description:
        "Your AI answers customer calls, works from your menu, takes orders and can text a payment link when enabled, even during your busiest hours.",
      bullets: [
        "Answers calls on your existing number",
        "Reads the order back before confirming",
        "Itemised SMS, with a payment link when enabled",
      ],
      tryLabel: "Try AI Phone Ordering",
      exploreLabel: "Explore Phone Ordering",
    },
    {
      slug: "website-widget",
      demoMode: "website",
      badge: "02 — AI Website Ordering (chat + voice)",
      title: "Turn Website Visitors into Paying Customers.",
      description:
        "Customers chat or speak with your AI on your own website, explore your menu, ask questions and order directly with your restaurant.",
      bullets: [
        "Orders by chat or voice",
        "Answers menu and restaurant questions",
        "Direct orders with 0% commission",
      ],
      tryLabel: "Try AI Website Ordering",
      exploreLabel: "Explore Website Ordering",
    },
    {
      slug: "table-reservations",
      demoMode: "booking",
      badge: "03 — AI Table Booking",
      title: "Fill More Tables. Spend Less Time Managing Bookings.",
      description:
        "Your AI takes table reservations over the phone and through your website, checks availability and offers other times when a slot is full.",
      bullets: [
        "Phone and website bookings",
        "Checks table availability",
        "Confirms automatically or waits for your approval",
      ],
      tryLabel: "Try AI Table Booking",
      exploreLabel: "Explore Table Booking",
    },
  ];

  return (
    <PublicLayout region={region}>
      {/* Hero */}
      <section className="relative mx-auto max-w-7xl px-5 pb-12 pt-10 sm:px-8 sm:pt-10 lg:px-10 lg:pb-16">
        <div className="dot-grid absolute inset-y-0 right-0 -z-10 w-1/2 opacity-45 [mask-image:linear-gradient(to_left,black,transparent)]" />
        <div className="grid items-center gap-12 lg:grid-cols-[1.12fr_0.88fr] lg:gap-10">
          <div className="min-w-0">
            <div className="mb-6 inline-flex flex-wrap items-center gap-2 rounded-full border bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm">
              <span className="size-2 rounded-full bg-success" /> One AI. Three Tasks. Always on Shift.
            </div>
            <h1 className="font-semibold leading-[1.06] tracking-[-0.6px] text-[clamp(2rem,6vw,2.85rem)] sm:text-[3.2rem] lg:text-[3.5rem] xl:text-[4rem]">
              <span className="block">Your AI</span>
              <span className="block sm:whitespace-nowrap">Restaurant Assistant.</span>
              <span className="block text-primary">Working 24/7.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">
              3onShift answers your restaurant’s calls, takes food orders over the phone and through
              your website, and handles table bookings. Even during your busiest hours, your team
              can focus on preparing food and serving customers. It answers around the clock, and
              accepts orders and bookings only within the trading hours you set.
            </p>

            <ul className="mt-6 grid max-w-xl grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs font-semibold text-foreground sm:gap-x-5 sm:text-sm">
              <li className="col-span-2 flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                <span className="min-w-0">{starterPriceLine(region)}</span>
              </li>
              {[
                `${region.currencySymbol}0 setup`,
                "0% order commission",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="size-4 shrink-0 text-success" /> {item}
                </li>
              ))}
              <li className="col-span-2 flex items-center gap-2">
                <Check className="size-4 shrink-0 text-success" /> Built in Australia
              </li>
            </ul>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-11 rounded-full px-7">
                <Link to={localizePath("/demo", region)} hash="try">
                  Try AI Live <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 rounded-full px-7">
                <Link to={localizePath("/book", region)}>
                  Book a Free Demo <ChevronRight />
                </Link>
              </Button>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[520px]">
            <img
              src="/hero-assistant.webp"
              alt="3onShift — Your AI Restaurant Assistant working 24/7"
              className="w-full rounded-[2rem] border bg-card object-cover shadow-2xl"
              fetchPriority="high"
            />
          </div>
        </div>
      </section>

      <section
        aria-label="Built for hospitality"
        className="overflow-hidden bg-sidebar text-sidebar-foreground"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-5 px-5 py-4 sm:px-8 lg:px-10">
          <p className="shrink-0 text-xs font-semibold uppercase tracking-widest text-sidebar-primary">
            Built for
          </p>
          <div className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
            <ul className="marquee-track flex items-center text-sm font-medium">
              {[0, 1].map((dup) =>
                [
                  { label: "Restaurants", icon: UtensilsCrossed },
                  { label: "Cafés", icon: Coffee },
                  { label: "Bistros", icon: Wine },
                  { label: "Takeaway Shops", icon: ShoppingBag },
                  { label: "Food Trucks", icon: Truck },
                  { label: "Bakeries", icon: Croissant },
                ].map(({ label, icon: Icon }) => (
                  <li
                    key={`${dup}-${label}`}
                    aria-hidden={dup === 1 ? true : undefined}
                    className="mr-10 flex shrink-0 items-center gap-2 whitespace-nowrap"
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-sidebar-primary" />
                    <span>{label}</span>
                  </li>
                )),
              )}
            </ul>
          </div>
        </div>
      </section>

      {/* Pain point, then video */}
      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14 lg:px-10">
        <div className="grid items-center gap-10 rounded-[2.25rem] border bg-card p-6 shadow-sm sm:p-10 lg:grid-cols-[1.05fr_0.95fr] lg:p-14">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              Friday night, 7pm
            </p>
            <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
              The restaurant is full, and the phone keeps ringing.
            </h2>
            <ul className="mt-6 space-y-4">
              {PAIN_POINTS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 text-sm leading-6 text-muted-foreground">
                    <strong className="text-foreground">{title}.</strong> {text}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm font-semibold leading-6 text-foreground">
              Every missed call could be a missed order. Let your AI assistant answer while your
              team keeps serving.
            </p>
            <div className="mt-6">
              <Button
                type="button"
                size="lg"
                className="h-11 gap-2 rounded-full px-7"
                onClick={() => {
                  const video = document.querySelector<HTMLVideoElement>(
                    'video[aria-label="3onShift introduction video"]',
                  );
                  if (!video) return;
                  video.scrollIntoView({ behavior: "smooth", block: "center" });
                  void video.play().catch(() => {});
                }}
              >
                <Play className="size-4" aria-hidden="true" /> How It Works
              </Button>
            </div>
          </div>
          <HeroVideo />
        </div>
      </section>

      {/* Three services */}
      <section
        id="complete-platform"
        className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8 lg:px-10"
      >
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
            One AI Assistant. <span className="text-primary">Three Tasks.</span>
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {services.map((job) => {
            const Icon = SOLUTION_ICONS[job.slug];
            return (
              <article
                key={job.slug}
                className="group flex flex-col justify-between rounded-3xl border bg-card p-6 shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/40 hover:shadow-xl"
              >
                <div>
                  <SolutionFeaturedVisual slug={job.slug} />
                  <span className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                    <Icon className="size-3.5 shrink-0" /> {job.badge}
                  </span>
                  <h3 className="mt-3.5 text-xl font-semibold tracking-tight group-hover:text-primary">
                    {job.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{job.description}</p>
                  <ul className="mt-4 space-y-2 text-xs text-foreground">
                    {job.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-success" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-6 flex flex-col gap-2 border-t pt-4">
                  <Button asChild size="sm" className="w-full rounded-full">
                    <Link
                      to={localizePath("/demo", region)}
                      search={{ mode: job.demoMode }}
                      hash="try"
                    >
                      {job.tryLabel} <ArrowRight />
                    </Link>
                  </Button>
                  <Link
                    to={localizePath(`/solutions/${job.slug}`, region)}
                    className="inline-flex items-center justify-center gap-1.5 py-1 text-xs font-semibold text-primary hover:underline"
                  >
                    {job.exploreLabel} <ArrowRight className="size-3" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Business Benefits & Comparison */}
      <ServiceComparisonSection region={region} />

      {/* How It Works – Interactive Diagram */}
      <div id="how-it-works" className="scroll-mt-20">
        <RestaurantFlowSection region={region} />
      </div>

      {/* Powerful Features */}
      <FeaturesSection region={region} />

      {/* Pricing */}
      <PricingSection region={region} className="border-y bg-card/40" />

      {/* About teaser */}
      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:px-10">
        <div className="overflow-hidden rounded-[2.25rem] border border-white/10 bg-[#102D19] text-white shadow-xl">
          <div className="grid items-center lg:grid-cols-[1.05fr_0.95fr]">
            <div className="p-8 sm:p-12">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#F35C02]">
                THE STORY BEHIND 3ONSHIFT
              </p>
              <h2 className="mt-3 text-balance text-3xl font-semibold leading-[1.1] tracking-[-0.6px] text-white sm:text-4xl">
                Born in Australia.
              </h2>
              <p className="mt-4 text-sm leading-7 text-white/80 sm:text-base">
                We asked what would happen if someone could take care of phone orders, website
                orders and table bookings at the same time, without taking a break. That idea became
                3onShift.
              </p>
              <Button
                asChild
                size="lg"
                className="mt-6 rounded-full bg-[#F35C02] px-8 text-white hover:bg-[#d95202]"
              >
                <Link to={localizePath("/about", region)}>
                  Discover Our Story <ArrowRight />
                </Link>
              </Button>
            </div>
            <div className="relative h-full min-h-[240px] lg:min-h-[340px]">
              <img
                src="/about-friday-rush.jpg"
                alt="Busy restaurant during a Friday night dinner rush"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-4xl scroll-mt-10 px-5 pb-12 sm:px-8">
        <div className="text-center">
          <h2 className="text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
            Your Questions. <span className="text-primary">Answered.</span>
          </h2>
        </div>
        <div className="mt-10 divide-y border-y">
          {getHomepagePriorityFaqs(region).map((item, idx) => (
            <details key={item.id} open={idx === 0} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-sans text-base font-semibold">
                {item.q}
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full border text-lg font-normal transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 max-w-2xl pr-10 text-sm leading-7 text-muted-foreground">
                {item.a}
              </p>
            </details>
          ))}
        </div>
        <div className="mt-8 text-center">
          <Button asChild variant="outline" size="lg" className="rounded-full px-7">
            <Link to={localizePath("/faq", region)}>
              View All FAQs <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* Final call to action */}
      <section className="px-5 pb-14 sm:px-8 md:pb-10 lg:px-10">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#F35C02] px-6 py-10 text-center text-white sm:px-12 sm:py-14">
          <div className="dot-grid absolute inset-0 opacity-15" />
          <div className="relative">
            <h2 className="mx-auto max-w-3xl text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.6px] sm:text-5xl">
              Ready to Put AI to Work for Your Restaurant?
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-white/90">
              See it with your own menu, hours and phone number in a free personalised demo.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-[#102D19] px-8 text-white hover:bg-[#102D19]/90"
              >
                <Link to={localizePath("/book", region)}>
                  Book a Free Demo <ArrowRight />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-white px-8 text-[#102D19] hover:bg-white/90"
              >
                <Link to={localizePath("/demo", region)} hash="try">
                  Try AI Live <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 p-3 backdrop-blur-md md:hidden">
        <Button asChild className="w-full rounded-full" size="lg">
          <Link to={localizePath("/book", region)}>
            Book a Free Demo <ArrowRight />
          </Link>
        </Button>
      </div>
    </PublicLayout>
  );
}
