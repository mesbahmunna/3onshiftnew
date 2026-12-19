import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  Clock,
  Globe,
  Link2,
  MailCheck,
  MessageSquare,
  Palette,
  PencilLine,
  PhoneCall,
  QrCode,
  Share2,
  Users,
  UtensilsCrossed,
  X,
  XCircle,
} from "lucide-react";
import {
  BookingJourneyAndDashboardSection,
  BookingLiveDemoSection,
} from "@/components/ai-booking-page/ai-booking-experience";
import {
  AvailabilityAndSelfServiceSection,
} from "@/components/ai-booking-page/ai-booking-tools";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";

const PROBLEM_ROWS = [
  ["Missed booking calls during busy hours", "AI answers reservation enquiries"],
  ["Manual booking diaries", "Centralised digital calendar"],
  ["Customers calling to check availability", "Live availability checks"],
  ["Risk of overlapping reservations", "Shared capacity and availability management"],
  ["Staff manually confirming reservations", "Automated booking confirmations"],
  ["Booking requests outside opening hours", "24/7 booking assistance"],
  ["Customers calling to change bookings", "Self-service booking management"],
  ["Per-guest or per-booking commission", "Zero booking commission"],
  ["Separate phone and online reservations", "Connected booking channels"],
] as const;

const BOOKING_FEATURES = [
  { icon: PhoneCall, title: "AI Phone Reservations", text: "Accept reservations through natural phone conversations." },
  { icon: MessageSquare, title: "AI Chat Reservations", text: "Let guests book directly inside website chat." },
  { icon: CalendarDays, title: "Online Booking Calendar", text: "Clean calendar embedded directly on your website." },
  { icon: Clock, title: "Live Availability", text: "Real-time table checks across all connected channels." },
  { icon: Users, title: "Guest Capacity Management", text: "Prevent overbooking with overlap-aware limits." },
  { icon: UtensilsCrossed, title: "Dining Session Controls", text: "Separate Lunch, Afternoon and Dinner booking windows." },
  { icon: MailCheck, title: "Confirmation Your Way", text: "Confirm bookings automatically, or review each request first." },
  { icon: PencilLine, title: "Booking Modifications", text: "Let guests adjust bookings subject to availability." },
  { icon: XCircle, title: "Self-Service Cancellations", text: "Release cancelled table capacity automatically." },
  { icon: BarChart3, title: "Centralised Dashboard", text: "Manage every reservation from one shared board." },
  { icon: Globe, title: "Multilingual AI Assistance", text: "Choose from 12 language and accent options, including 4 English accents." },
  { icon: Palette, title: "Branded Booking Experience", text: "Match your booking calendar to your restaurant identity." },
];

const BOOKING_FAQS = [
  ["What is AI Table Booking?", "AI Table Booking allows your restaurant to accept and manage reservations automatically through phone calls, website conversations and an online reservation calendar."],
  ["Can customers reserve a table by calling my restaurant?", "Yes. Your AI assistant collects the booking details and checks availability. Depending on your settings, the booking is confirmed straight away or held as a request until your team approves it."],
  ["Can customers book directly through my website?", "Yes. Customers can use your online booking calendar or interact with your AI assistant to reserve a table."],
  ["How does 3onShift help prevent double bookings?", "Connected booking channels share the same availability information. The system checks existing reservations and configured capacity before accepting new bookings."],
  ["What happens if my restaurant is fully booked?", "Your AI can inform customers that their preferred time is unavailable and suggest alternative available times."],
  ["Can I control how many guests can book?", "Yes. You can configure your restaurant's available capacity and maximum group size for reservations."],
  ["Can I manage lunch and dinner bookings separately?", "Yes. You can configure different dining sessions, booking times and availability according to your restaurant's operating hours."],
  ["Can customers change or cancel their reservations?", "Yes. Each guest gets a booking management link to change or cancel their reservation, up to the cutoff time your restaurant sets."],
  ["Can I block bookings on public holidays or private event dates?", "Yes. You can configure closures and special trading hours to keep your booking availability up to date."],
  ["Can customers book outside restaurant opening hours?", "Yes. Customers can request reservations around the clock for available future dining times."],
  ["Do I need a website to accept bookings?", "No. You can use your dedicated reservation link or accept bookings through your AI phone assistant."],
  ["Can I share my booking link on social media?", "Yes. Your dedicated booking link can be shared through social media profiles, digital promotions, emails and QR codes."],
  ["Does 3onShift charge a fee for every booking or guest?", "No. 3onShift operates on a subscription model with zero booking commission."],
  ["Can I continue using my existing reservation system?", "Compatibility and synchronisation depend on your existing provider. Contact our team to discuss your setup before running multiple reservation systems together."],
  ["Does AI Table Booking include food ordering?", "Yes. Under the current Complete Plan, you also receive AI Phone Ordering and AI Website Ordering within the same subscription."],
  ["Can I try the booking experience before subscribing?", "Yes. Explore our interactive booking demonstration or schedule a personalised demonstration with our team."],
] as const;

function HeroBookingVideoCard() {
  return (
    <video
      className="mx-auto aspect-square w-full max-w-[520px] rounded-[2rem] border bg-sidebar object-contain shadow-2xl"
      src="/table-booking-demo.mp4"
      width={1080}
      height={1080}
      preload="metadata"
      playsInline
      controls
      aria-label="AI table booking demo video"
    />
  );
}

export function AiTableBookingView({
  region: propRegion = DEFAULT_REGION,
}: {
  region?: RegionConfig;
}) {
  const region = useResolvedRegion(propRegion);
  const { growth, complete } = region.plans;
  const completeDaily = `${region.currencySymbol}${((complete.amount * 12) / 365).toFixed(2)}`;

  const scrollToDemo = () => {
    document.getElementById("experience-booking")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <PublicLayout region={region}>
      {/* Section 01 — Hero */}
      <section className="mx-auto max-w-7xl px-5 pb-10 pt-10 sm:px-8 sm:pt-10 lg:px-10">
        <div className="grid items-center gap-12 lg:grid-cols-[1.08fr_0.92fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-primary shadow-sm">
              <CalendarDays className="size-3.5" /> AI TABLE BOOKING
            </p>
            <h1 className="mt-5 text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              Let AI Take the Bookings.
              <span className="block italic text-primary">You Take Care of the Guests.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
              Accept table reservations through phone calls, website conversations and online
              bookings, all connected to one intelligent reservation system. 3onShift checks
              availability, confirms reservations and keeps your bookings organised automatically,
              even when your restaurant is closed.
            </p>
            <p className="mt-3 text-sm font-semibold text-foreground">
              More convenience for your guests. Less administration for your team.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button size="lg" className="h-12 rounded-full px-7" onClick={scrollToDemo}>
                Try a Live Table Booking <ArrowRight />
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-full px-7">
                <Link to={localizePath("/book", region)}>
                  Book a Free Demo <ArrowRight />
                </Link>
              </Button>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> 24/7 Reservation Assistance
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> Zero Booking Commission
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> One Central Booking Calendar
              </span>
            </div>
            <p className="mt-3 text-xs font-medium text-foreground">
              Included in our Complete Plan from <strong>{complete.formatted}/month</strong>.
            </p>
          </div>
          <HeroBookingVideoCard />
        </div>
      </section>

      {/* Section 02 — Value Highlights Strip */}
      <section className="mx-auto max-w-7xl px-5 pb-10 sm:px-8 lg:px-10">
        <div className="grid grid-cols-2 gap-6 rounded-3xl bg-[#102D19] px-6 py-8 text-center text-white shadow-lg md:grid-cols-4 sm:px-10">
          {[
            { value: "24/7", label: "Booking Assistance" },
            { value: "0%", label: "Booking Commission" },
            { value: "3 Ways", label: "To Make a Reservation" },
            { value: "1 Calendar", label: "All Bookings Connected" },
          ].map((stat) => (
            <div key={stat.label}>
              <p className="font-display text-2xl font-semibold text-[#F35C02] sm:text-4xl">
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
        <div className="mx-auto max-w-6xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              DOES THIS SOUND FAMILIAR?
            </p>
            <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
              Your Tables Are Filling Up.
              <span className="block text-primary">So Is Your To-Do List.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
              Managing reservations shouldn't mean constantly answering calls, checking diaries and
              switching between different systems. With 3onShift, your bookings come together in one
              place.
            </p>
          </div>

          <div className="mt-10 overflow-hidden rounded-3xl border bg-card shadow-sm">
            <div className="grid grid-cols-2 border-b text-xs font-bold uppercase tracking-wider">
              <div className="flex items-center gap-2 bg-muted/60 px-6 py-4 text-muted-foreground">
                <X className="size-4 text-destructive" /> Traditional Reservation Management
              </div>
              <div className="flex items-center gap-2 bg-emerald-50/80 px-6 py-4 text-[#102D19]">
                <Check className="size-4 text-success" /> With 3onShift
              </div>
            </div>
            <div className="divide-y text-sm">
              {PROBLEM_ROWS.map(([oldWay, newWay]) => (
                <div key={oldWay} className="grid grid-cols-2">
                  <div className="flex items-center gap-2.5 bg-muted/25 px-6 py-3.5 text-muted-foreground">
                    <X className="size-4 shrink-0 text-destructive" /> {oldWay}
                  </div>
                  <div className="flex items-center gap-2.5 bg-emerald-50/45 px-6 py-3.5 font-medium text-[#102D19]">
                    <Check className="size-4 shrink-0 text-success" /> {newWay}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-5 text-center text-sm font-semibold text-foreground">
            Spend less time managing reservations and more time welcoming guests.
          </p>
        </div>
      </section>

      {/* Section 04 — Live Interactive Booking */}
      <BookingLiveDemoSection />

      {/* Sections 05 & 06 — Automation Journey + Centralised Dashboard */}
      <BookingJourneyAndDashboardSection />

      {/* Sections 07 & 08 — Availability Management + Customer Self-Service */}
      <AvailabilityAndSelfServiceSection />

      {/* Section 10 — Website Integration */}
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            MAKE BOOKING EFFORTLESS
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            Let Customers Book Directly <span className="text-primary">From Your Website.</span>
          </h2>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: Globe, title: "Your Website", text: "Add a reservation calendar directly to your website." },
            { icon: PhoneCall, title: "AI Phone Assistant", text: "Accept reservations through natural phone conversations." },
            { icon: MessageSquare, title: "AI Website Chat", text: "Let customers request and confirm bookings through chat." },
            { icon: Link2, title: "Dedicated Booking Link", text: "Share your reservation page without requiring a full website." },
            { icon: Share2, title: "Social Media", text: "Share your booking link through your social media profiles." },
            { icon: QrCode, title: "QR Codes", text: "Direct customers to your booking page from menus, flyers and promos." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border bg-card p-5 shadow-sm">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="mt-3.5 text-base font-semibold">{title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 11 — Powerful Features (12 compact cards) */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              BUILT FOR MODERN HOSPITALITY
            </p>
            <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
              Everything You Need to
              <span className="block text-primary">Manage Reservations Smarter.</span>
            </h2>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {BOOKING_FEATURES.map(({ icon: Icon, title, text }) => (
              <article key={title} className="rounded-3xl border bg-background p-5 shadow-sm">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-3.5 text-base font-semibold">{title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Section 12 — Getting Started */}
      <section className="mx-auto max-w-6xl px-5 py-12 text-center sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">SIMPLE SETUP</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Start Taking Reservations <span className="text-primary">in Three Simple Steps.</span>
        </h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            {
              step: "01",
              title: "Set Your Availability",
              text: "Add your restaurant's trading hours, dining sessions and seating capacity.",
            },
            {
              step: "02",
              title: "Customise Your Booking Rules",
              text: "Configure guest limits, booking intervals, dining durations and closures.",
            },
            {
              step: "03",
              title: "Connect & Go Live",
              text: "Connect your phone and website, test your reservation system and start accepting bookings.",
            },
          ].map((s) => (
            <div key={s.step} className="rounded-3xl border bg-card p-6 text-left shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">{s.step}</p>
              <h3 className="mt-2 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-6 max-w-xl text-sm font-medium text-muted-foreground">
          No technical expertise required — with full human support from us.
        </p>
        <Button asChild size="lg" className="mt-5 rounded-full px-8">
          <Link to={localizePath("/book", region)}>
            Book a Free Demo <ArrowRight />
          </Link>
        </Button>
      </section>

      {/* Section 13 — Complete Plan Pricing */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              ONE PLAN. ALL THREE SERVICES.
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
              More Than a Booking System.
              <span className="block text-primary">Your Complete AI Restaurant Assistant.</span>
            </h2>
          </div>

          <div className="mt-10 rounded-[2.25rem] bg-[#102D19] p-8 text-white shadow-xl sm:p-10">
            <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-white/15 pb-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#F35C02]">
                  COMPLETE PLAN
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-display text-5xl font-semibold">{complete.formatted}</span>
                  <span className="text-sm text-white/70">/ month · {region.taxLabel}</span>
                </div>
                <p className="mt-1 text-xs font-medium text-[#F35C02]">
                  Approximately {completeDaily} per day.
                </p>
              </div>
              <div className="space-y-1 text-xs font-semibold text-emerald-300">
                <p>✓ 0% Order Commission</p>
                <p>✓ 0% Booking Commission</p>
                <p>✓ {region.currencySymbol}0 Setup Fee</p>
              </div>
            </div>

            <div className="mt-6 grid gap-6 text-sm md:grid-cols-3">
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#F35C02]">
                  AI Phone Ordering
                </p>
                <ul className="space-y-1.5 text-white/85">
                  <li>Automated call answering</li>
                  <li>Food ordering</li>
                  <li>Intelligent upselling</li>
                  <li>Payment links</li>
                  <li>Kitchen notifications</li>
                </ul>
              </div>
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#F35C02]">
                  AI Website Ordering
                </p>
                <ul className="space-y-1.5 text-white/85">
                  <li>Website chat ordering</li>
                  <li>Browser voice ordering</li>
                  <li>Menu assistance</li>
                  <li>Direct online orders</li>
                  <li>Kitchen notifications</li>
                </ul>
              </div>
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#F35C02]">
                  AI Table Booking
                </p>
                <ul className="space-y-1.5 text-white/85">
                  <li>Phone reservations</li>
                  <li>Website reservations</li>
                  <li>Live availability</li>
                  <li>Booking confirmations</li>
                  <li>Centralised calendar</li>
                </ul>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="rounded-full bg-[#F35C02] px-8 hover:bg-[#d95202]">
                <Link to={localizePath("/book", region)}>
                  Book a Free Demo <ArrowRight />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="rounded-full border-white/25 bg-transparent px-8 text-white hover:bg-white/10 hover:text-white"
              >
                <Link to={localizePath("/book", region)}>Book a Free Demo</Link>
              </Button>
            </div>
            <p className="mt-5 text-xs text-white/70">
              Already on the Growth Plan ({growth.formatted}/mo)? Unlock AI Table Booking for just{" "}
              <strong className="text-white">
                {region.currencySymbol}
                {Math.max(0, complete.amount - growth.amount)} more per month
              </strong>
              .
            </p>
          </div>
        </div>
      </section>

      {/* Section 14 — FAQs */}
      <section className="mx-auto max-w-4xl px-5 py-12 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">FAQs</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
            Everything You Need to Know About AI Table Booking
          </h2>
        </div>
        <div className="mt-10 divide-y border-y">
          {BOOKING_FAQS.map(([q, a], idx) => (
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

      {/* Section 15 — Final CTA */}
      <section className="px-5 pb-14 sm:px-8 lg:px-10">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#F35C02] px-6 py-10 text-center text-white sm:px-12 sm:py-16">
          <div className="dot-grid absolute inset-0 opacity-15" />
          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/90">
              YOUR NEXT GUEST COULD BE LOOKING FOR A TABLE RIGHT NOW
            </p>
            <h2 className="mx-auto mt-4 max-w-3xl text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              Let Them Book.
              <span className="block italic">Even When You're Busy.</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-white/90">
              Give your guests the convenience of booking whenever it suits them, while your AI
              assistant keeps your reservations organised. More time for hospitality. Less time
              managing bookings.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button
                size="lg"
                onClick={scrollToDemo}
                className="h-12 rounded-full bg-[#102D19] px-8 text-white hover:bg-[#102D19]/90"
              >
                Try a Table Booking <ArrowRight />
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
              ✓ 24/7 Booking Assistance &nbsp; ✓ Zero Booking Commission &nbsp; ✓ All Three AI
              Services
            </p>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
