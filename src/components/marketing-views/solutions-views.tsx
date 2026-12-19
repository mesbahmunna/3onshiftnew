import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  AudioLines,
  Bot,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Globe,
  Layers,
  MapPin,
  MessageSquare,
  Phone,
  PhoneCall,
  PhoneForwarded,
  Printer,
  ShieldCheck,
} from "lucide-react";
import { AiTableBookingView } from "@/components/ai-booking-page/ai-booking-view";
import { AiChatOrderingView } from "@/components/ai-chat-page/ai-chat-view";
import { AiPhoneOrderingView } from "@/components/ai-phone-page/ai-phone-view";
import { PublicLayout } from "@/components/public-layout";
import { SolutionFeaturedVisual } from "@/components/solution-featured-visuals";
import { SolutionPageTemplate } from "@/components/solution-page";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { SOLUTIONS, type SolutionSlug } from "@/lib/marketing-data";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";

const ICONS: Record<SolutionSlug, typeof PhoneCall> = {
  "ai-phone-receptionist": PhoneCall,
  "website-widget": Globe,
  "table-reservations": CalendarDays,
};

export function SolutionsHubView({ region: propRegion = DEFAULT_REGION }: { region?: RegionConfig }) {
  const region = useResolvedRegion(propRegion);
  const { starter, growth, complete } = region.plans;
  const solutionPlans: Record<SolutionSlug, string> = {
    "ai-phone-receptionist": `Starter · ${starter.formatted}/mo`,
    "website-widget": `Growth · ${growth.formatted}/mo`,
    "table-reservations": `Complete · ${complete.formatted}/mo`,
  };

  return (
    <PublicLayout region={region}>
      <section className="mx-auto max-w-7xl px-5 pb-10 pt-12 sm:px-8 sm:pt-10 lg:px-10">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-sm">
            <span className="size-2 rounded-full bg-success" /> 0% commission ·{" "}
            {region.currencySymbol}0 setup fee · One menu for every channel
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            3onShift Solutions · {region.name}
          </p>
          <h1 className="mt-3 text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-6xl">
            Every guest channel connected to one menu and one rulebook.
          </h1>
          <p className="mt-5 text-base leading-7 text-muted-foreground sm:text-lg">
            Whether guests call your {region.countryAdjective} venue phone, chat on your website,
            or book an inline table, 3onShift validates every detail against your live hours,
            capacity, and menu.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {SOLUTIONS.map((sol) => {
            const Icon = ICONS[sol.slug];
            return (
              <article
                key={sol.slug}
                className="group flex flex-col justify-between rounded-3xl border bg-card p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl"
              >
                <div>
                  <SolutionFeaturedVisual slug={sol.slug} />
                  <div className="mt-5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                      <Icon className="size-3.5" /> {sol.eyebrow}
                    </span>
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {solutionPlans[sol.slug]}
                    </span>
                  </div>
                  <h2 className="mt-4 text-2xl font-semibold tracking-tight">{sol.title}</h2>
                  <p className="mt-2.5 text-sm leading-6 text-muted-foreground">
                    {sol.heroSubtitle}
                  </p>
                </div>

                <div className="mt-6 border-t pt-4">
                  <Button
                    asChild
                    variant="ghost"
                    className="h-auto p-0 font-semibold text-primary hover:bg-transparent"
                  >
                    <Link to={localizePath(sol.to, region)}>
                      Explore {sol.title} <ArrowRight />
                    </Link>
                  </Button>
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-10 grid gap-4 rounded-3xl border bg-card p-6 sm:grid-cols-3">
          {[
            "0% per-order or booking commission",
            `${region.currencySymbol}0 setup fee · Handles several calls at once`,
            "SMS payment links when enabled, or pay on pickup",
          ].map((point) => (
            <div key={point} className="flex items-center gap-2.5 text-sm font-medium">
              <Check className="size-4 shrink-0 text-success" />
              <span>{point}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: 4-Column Platform Metrics Strip */}
      <section className="border-y bg-muted/30 py-14">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { value: "24/7", label: "Calls answered", note: "Orders accepted within your trading hours" },
              { value: "0%", label: "Order & booking commission", note: "Payment processing fees are separate" },
              {
                value: "12",
                label: "Language and accent options",
                note: `Including 4 English accents and ${region.voiceAccentLabel}`,
              },
              { value: "3", label: "Guest channels", note: "Phone, website and table bookings" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-3xl border bg-card p-6 shadow-sm">
                <p className="font-display text-4xl font-semibold tracking-tight text-foreground">
                  {stat.value}
                </p>
                <p className="mt-2 font-sans text-sm font-semibold">{stat.label}</p>
                <p className="mt-1 text-xs text-muted-foreground">{stat.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: One Synced Rulebook */}
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            One synced rulebook
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Change once. Updated across phone, chat, and inline booking.
          </h2>
          <p className="mt-4 text-sm leading-6 text-muted-foreground sm:text-base">
            Every 3onShift solution reads from the exact same menu items, allergen rules, opening
            hours, and capacity limits — eliminating double-handling between channels.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Layers,
              title: "Menu, modifiers & allergens",
              body: `Mark a dish 86'd or adjust prices once in your workspace. AI phone callers, website chat, and ${region.pickupWord} menus enforce it immediately.`,
            },
            {
              icon: Clock,
              title: "Opening hours & special dates",
              body: `Shared ${region.timezoneBadge} schedules and prep-time cutoffs govern ${region.pickupWord} windows, delivery slots, and dine-in seating together.`,
            },
            {
              icon: ShieldCheck,
              title: `Delivery zones & ${region.postalWord}s`,
              body: `Approved ${region.postalWord} limits, radius rules, and SMS payment links (when enabled) follow the same rules across phone and website orders.`,
            },
          ].map((card) => (
            <div key={card.title} className="rounded-3xl border bg-card p-7 shadow-sm">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <card.icon className="size-5" />
              </div>
              <h3 className="mt-5 font-sans text-lg font-semibold">{card.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{card.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 5: Zero-Disruption Phone, Printer & POS Compatibility */}
      <section className="border-y bg-sidebar py-12 text-sidebar-foreground">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              Zero disruption
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Fits your existing phone number, devices and website
            </h2>
            <p className="mt-4 text-sm leading-6 text-sidebar-foreground/75 sm:text-base">
              Keep the phone number regulars already know. 3onShift is a standalone dashboard that
              runs alongside your {region.posWord}; ask us to check {region.posWord} and hardware compatibility.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: PhoneCall,
                title: `Keep or forward your ${region.phoneDialPrefix} number`,
                body: `Forward missed, busy, or all calls to 3onShift in minutes — or configure a ${region.countryAdjective} voice line during onboarding.`,
              },
              {
                icon: Printer,
                title: "Kitchen tickets from the dashboard",
                body: "See confirmed orders on your tablet or computer and print kitchen tickets from the dashboard.",
              },
              {
                icon: Globe,
                title: "One snippet for any website builder",
                body: "Paste one lightweight embed code into WordPress, Shopify, Wix, Squarespace, or custom HTML to match your brand colours.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-3xl border border-sidebar-border bg-sidebar-accent/40 p-7"
              >
                <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                  <item.icon className="size-5" />
                </div>
                <h3 className="mt-5 font-sans text-lg font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-sidebar-foreground/75">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 6: Quick Plan Eligibility Bar + Section 7: Bottom CTA */}
      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:px-10">
        <div className="rounded-3xl border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                Transparent monthly tiers ({region.currency})
              </p>
              <h2 className="mt-1 text-2xl font-semibold">Pick the solutions your venue needs</h2>
            </div>
            <Button asChild variant="outline" size="sm" className="rounded-full">
              <Link to={localizePath("/pricing", region)}>
                Compare plans <ArrowRight />
              </Link>
            </Button>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                plan: "Starter",
                price: `${starter.formatted}/mo`,
                note: "AI Phone, Orders & Menu Setup",
                href: localizePath("/solutions/ai-phone-receptionist", region),
              },
              {
                plan: "Growth",
                price: `${growth.formatted}/mo`,
                note: "Starter + Website Chat & Talk Widget",
                href: localizePath("/solutions/website-widget", region),
              },
              {
                plan: "Complete",
                price: `${complete.formatted}/mo`,
                note: "Growth + Inline Table Reservations & Embed",
                href: localizePath("/solutions/table-reservations", region),
              },
            ].map((tier) => (
              <Link
                key={tier.plan}
                to={tier.href}
                className="flex items-center justify-between rounded-2xl border bg-muted/25 px-5 py-4 transition-colors hover:border-primary/40 hover:bg-muted/45"
              >
                <div>
                  <p className="font-sans text-sm font-semibold">{tier.plan}</p>
                  <p className="text-xs text-muted-foreground">{tier.note}</p>
                </div>
                <span className="font-display text-lg font-semibold text-primary">
                  {tier.price}
                </span>
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-10 rounded-3xl border bg-muted/40 p-8 sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold">Not sure which setup fits your venue?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Chat with our team for a quick walkthrough tailored to your service hours, menu, and
              phone setup.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3 sm:mt-0">
            <Button asChild className="rounded-full">
              <Link to={localizePath("/book", region)}>
                Book a demo <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-full">
              <Link to={localizePath("/contact", region)} search={{ topic: "demo" }}>
                Contact us
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export function AiPhoneReceptionistView({ region: propRegion = DEFAULT_REGION }: { region?: RegionConfig }) {
  const region = useResolvedRegion(propRegion);
  return <AiPhoneOrderingView region={region} />;
}

export function WebsiteWidgetSolutionView({ region: propRegion = DEFAULT_REGION }: { region?: RegionConfig }) {
  const region = useResolvedRegion(propRegion);
  return <AiChatOrderingView region={region} />;
}

export function TableReservationsSolutionView({
  region: propRegion = DEFAULT_REGION,
}: {
  region?: RegionConfig;
}) {
  const region = useResolvedRegion(propRegion);
  return <AiTableBookingView region={region} />;
}
