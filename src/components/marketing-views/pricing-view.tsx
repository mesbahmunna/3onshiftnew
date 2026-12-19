import { Link } from "@tanstack/react-router";
import { ArrowRight, Building2, Check, ChevronDown, Globe, Trophy } from "lucide-react";
import {
  DetailedComparisonSection,
} from "@/components/pricing-page/pricing-comparison-and-calc";
import { PRICING_USAGE_NOTE } from "@/components/pricing-section";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { DEFAULT_REGION, REGIONS, localizePath, type RegionConfig } from "@/lib/regions";
import type { SubscriptionPlanId } from "@/lib/subscription-rules";
import { cn } from "@/lib/utils";

function dailyStr(amount: number, sym: string): string {
  return `${sym}${((amount * 12) / 365).toFixed(2)}`;
}

function dailyDiffStr(diff: number, sym: string): string {
  const perDay = (diff * 12) / 365;
  if (perDay < 1 && sym === "$") return `${Math.round(perDay * 100)}¢/day`;
  return `${sym}${perDay.toFixed(2)}/day`;
}

export function PricingView({
  region: propRegion = DEFAULT_REGION,
  audPlans,
}: {
  region?: RegionConfig;
  audPlans?: { id: SubscriptionPlanId; monthlyCents: number }[];
}) {
  const baseRegion = useResolvedRegion(propRegion);
  const overridePrice = (id: SubscriptionPlanId) => {
    if (baseRegion.code !== "au" || !audPlans?.length) return baseRegion.plans[id];
    const match = audPlans.find((plan) => plan.id === id);
    if (!match) return baseRegion.plans[id];
    const amount = Math.round(match.monthlyCents / 100);
    return {
      ...baseRegion.plans[id],
      amount,
      formatted: `${baseRegion.currencySymbol}${amount.toLocaleString("en-AU")}`,
    };
  };
  const region: RegionConfig = {
    ...baseRegion,
    plans: {
      starter: overridePrice("starter"),
      growth: overridePrice("growth"),
      complete: overridePrice("complete"),
    },
  };
  const { starter, growth, complete } = region.plans;
  const sym = region.currencySymbol;
  const gDiff = Math.max(0, growth.amount - starter.amount);
  const cDiff = Math.max(0, complete.amount - growth.amount);
  const scDiff = Math.max(0, complete.amount - starter.amount);

  const cards = [
    {
      id: "starter",
      eyebrow: "AI PHONE ORDERING",
      name: "Starter",
      price: starter.formatted,
      daily: dailyStr(starter.amount, sym),
      description:
        "Perfect for restaurants looking to automate incoming calls and capture more phone orders.",
      leadIn: "What's included",
      features: [
        "AI phone answering 24/7",
        "Automated phone ordering",
        "Existing phone number forwarding",
        "AI menu management",
        "Pickup and delivery ordering",
        "Intelligent upselling",
        "SMS order confirmations",
        "SMS payment links (when enabled)",
        "Kitchen tickets from the dashboard",
        "Restaurant dashboard",
        "Zero order commission",
      ],
      upgradeNote: null as string | null,
      cta: "Book a Free Demo",
      exploreLabel: "Explore AI Phone Ordering",
      exploreTo: "/solutions/ai-phone-receptionist",
      featured: false,
    },
    {
      id: "growth",
      eyebrow: "PHONE & WEBSITE ORDERING",
      name: "Growth",
      price: growth.formatted,
      daily: dailyStr(growth.amount, sym),
      description:
        "Perfect for restaurants looking to generate more direct orders through their phone and website.",
      leadIn: "Everything in Starter, plus",
      features: [
        "AI website ordering (chat + voice)",
        "Browser-based voice ordering",
        "Interactive menu assistance",
        "Direct website orders",
        "Personalised food recommendations",
        "Website order customisation",
        "Pay on pickup where you allow it",
        "Branded ordering experience",
        "Connected phone and website menu",
        "Centralised order management",
      ],
      upgradeNote: gDiff > 0 ? `Add website ordering for just ${sym}${gDiff} more per month.` : null,
      cta: "Book a Free Demo",
      exploreLabel: "Explore AI Website Ordering",
      exploreTo: "/solutions/website-widget",
      featured: false,
    },
    {
      id: "complete",
      eyebrow: "ALL THREE AI SERVICES",
      name: "Complete",
      price: complete.formatted,
      daily: dailyStr(complete.amount, sym),
      description:
        "Everything your restaurant needs to automate phone orders, website orders and table reservations through one AI assistant.",
      leadIn: "Everything in Growth, plus",
      features: [
        "AI phone reservations",
        "AI chat reservations",
        "Online table booking calendar",
        "Live availability checks",
        "Automatic or staff-approved confirmations",
        "Dining session management",
        "Guest capacity management",
        "Booking modifications and cancellations",
        "Centralised reservation dashboard",
        "0% booking commission",
      ],
      upgradeNote:
        cDiff > 0 ? `Unlock all three services for just ${sym}${cDiff} more per month.` : null,
      cta: "Book a Free Demo",
      exploreLabel: "Explore AI Table Booking",
      exploreTo: "/solutions/table-reservations",
      featured: true,
    },
  ];

  const pricingFaqs = [
    ["How much does 3onShift cost?", `Our ${region.countryAdjective} monthly subscription plans start from ${starter.formatted} for Starter, ${growth.formatted} for Growth and ${complete.formatted} for Complete, ${region.taxLabel}, per restaurant location.`],
    ["Are call minutes and SMS included in the price?", PRICING_USAGE_NOTE],
    ["What is the difference between the three plans?", "Starter includes AI Phone Ordering. Growth adds AI Website Ordering. Complete includes all three services, with AI Table Booking added to the Growth plan."],
    ["Does 3onShift charge commission on food orders?", "No. 3onShift takes zero commission on direct food orders, regardless of the value of the order."],
    ["Are there any per-person or table booking fees?", "No. The Complete plan includes table booking functionality without a 3onShift commission per guest or reservation."],
    ["Is there a setup or onboarding fee?", `There is no separate 3onShift setup fee across our standard subscription plans.`],
    ["Are payment processing fees included?", "Payment processing fees are separate from order commission. Your payment provider's applicable transaction fees may apply when processing customer payments."],
    ["Is pricing per restaurant or per location?", "Standard subscription pricing applies per restaurant location. Businesses operating multiple locations can contact our team to discuss their requirements."],
    ["Which plan is right for my restaurant?", "Starter is ideal for phone orders. Growth suits venues building direct website orders. Complete automates both ordering and table reservations."],
    ["Do I need to purchase all three services?", "No. Choose the subscription plan that includes the services your restaurant currently requires."],
    ["Can I continue using my existing delivery platforms?", "Yes. 3onShift allows you to develop your own direct ordering channel alongside your existing third-party platforms."],
    ["Do I need to purchase additional equipment?", "The dashboard is standalone and runs in a web browser on a tablet or computer, where you can print kitchen tickets. It does not connect to every POS or printer, so ask us to check your POS and hardware compatibility."],
    ["Is pricing available in my local currency?", "Select your country using the country and currency selector to view available plans, local pricing and applicable tax information."],
    ["Can I experience the AI before subscribing?", "Yes. Explore our interactive demonstrations or book a personalised demonstration to understand how 3onShift can support your restaurant."],
    ["Do you offer pricing for restaurant groups and franchises?", "Contact our team with your location count and operational requirements to discuss a tailored proposal."],
  ] as const;

  return (
    <PublicLayout region={region}>
      {/* Section 01 — Compact Pricing Hero */}
      <section className="mx-auto max-w-5xl px-5 pb-10 pt-10 text-center sm:px-8 sm:pt-14">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          SIMPLE. TRANSPARENT. AFFORDABLE.
        </p>
        <h1 className="mt-3 text-balance text-4xl font-semibold leading-[1.06] tracking-[-0.6px] sm:text-5xl lg:text-6xl">
          Simple Monthly Plans.
          <span className="block italic text-[#F35C02]">Zero Commission.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
          Take phone orders, accept website orders and manage table bookings with one intelligent AI
          assistant. Your Restaurant. Your Revenue. Your Choice.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Check className="size-3.5 text-success" /> 0% Order Commission
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="size-3.5 text-success" /> 0% Booking Commission
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="size-3.5 text-success" /> {sym}0 Setup Fee
          </span>
        </div>

        {/* Inline Country & Currency Selector */}
        <div className="mt-5 flex flex-col items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-1.5 text-xs font-semibold text-foreground shadow-sm hover:border-primary/40"
              >
                <Globe className="size-3.5 text-primary" />
                <span>
                  {region.name} ({region.currency})
                </span>
                <ChevronDown className="size-3.5 opacity-70" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="center" sideOffset={8} className="w-[260px] rounded-2xl p-2">
              <div className="space-y-0.5">
                {REGIONS.map((target) => (
                  <Link
                    key={target.code}
                    to={localizePath("/pricing", target)}
                    hrefLang={target.hreflang}
                    onClick={() => {
                      try {
                        window.localStorage.setItem("3onshift-region", target.code);
                      } catch {
                        // ignore
                      }
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors hover:bg-muted",
                      target.code === region.code
                        ? "bg-primary/10 font-semibold text-primary"
                        : "text-foreground",
                    )}
                  >
                    <span>{target.name}</span>
                    <span className="font-mono text-[11px] opacity-75">{target.currency}</span>
                  </Link>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <p className="text-[11px] text-muted-foreground">
            All prices are in {region.currency}, {region.taxLabel}, per restaurant location.
          </p>
        </div>
      </section>

      {/* Section 02 — Subscription Plans */}
      <section id="plans" className="mx-auto max-w-7xl scroll-mt-20 px-5 pb-12 sm:px-8 lg:px-10">
        <div className="grid items-stretch gap-6 lg:grid-cols-3">
          {cards.map((plan) => (
            <article
              key={plan.id}
              className={cn(
                "relative flex h-full flex-col rounded-3xl border p-6 shadow-sm sm:p-8",
                plan.featured
                  ? "border-[#F35C02] bg-[#102D19] text-white shadow-xl"
                  : "bg-card text-foreground",
              )}
            >
              {plan.featured && (
                <span className="absolute -top-3.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#F35C02] px-4 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-md">
                  <Trophy className="size-3" /> BEST VALUE
                </span>
              )}
              <div>
                <p
                  className={cn(
                    "text-[11px] font-bold uppercase tracking-[0.14em]",
                    plan.featured ? "text-[#F35C02]" : "text-primary",
                  )}
                >
                  {plan.eyebrow}
                </p>
                <h2 className="mt-1 text-2xl font-semibold">{plan.name}</h2>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-semibold sm:text-5xl">
                    {plan.price}
                  </span>
                  <span className={cn("text-sm", plan.featured ? "text-white/70" : "text-muted-foreground")}>
                    /month
                  </span>
                </div>
                <p className={cn("mt-1 text-xs font-medium", plan.featured ? "text-[#F35C02]" : "text-muted-foreground")}>
                  Approximately {plan.daily} a day
                </p>
                <p className={cn("mt-4 text-sm leading-6", plan.featured ? "text-white/80" : "text-muted-foreground")}>
                  {plan.description}
                </p>
                <p className={cn("mt-5 text-xs font-bold uppercase tracking-wider", plan.featured ? "text-white/90" : "text-foreground")}>
                  {plan.leadIn}
                </p>
                <ul className="mt-3 space-y-2 text-sm">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <Check className={cn("mt-0.5 size-4 shrink-0", plan.featured ? "text-emerald-400" : "text-success")} />
                      <span className={plan.featured ? "text-white/90" : "text-foreground"}>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-auto pt-8">
                {plan.upgradeNote && (
                  <p className={cn("mb-3 text-center text-xs font-medium", plan.featured ? "text-white/75" : "text-muted-foreground")}>
                    {plan.upgradeNote}
                  </p>
                )}
                <Button
                  asChild
                  size="lg"
                  variant={plan.featured ? "default" : "outline"}
                  className={cn(
                    "w-full rounded-full",
                    plan.featured && "bg-[#F35C02] text-white hover:bg-[#d95202]",
                  )}
                >
                  <Link to={localizePath("/book", region)}>
                    {plan.cta} <ArrowRight />
                  </Link>
                </Button>
                <Link
                  to={localizePath(plan.exploreTo, region)}
                  className={cn(
                    "mt-3 block text-center text-xs font-semibold hover:underline",
                    plan.featured ? "text-[#F35C02]" : "text-primary",
                  )}
                >
                  {plan.exploreLabel}
                </Link>
              </div>
            </article>
          ))}
        </div>
        <p className="mx-auto mt-8 max-w-3xl text-center text-xs leading-5 text-muted-foreground">
          {PRICING_USAGE_NOTE}
        </p>
      </section>

      {/* Section 03 — Upgrade Value Strip */}
      <section className="mx-auto max-w-7xl px-5 pb-12 sm:px-8 lg:px-10">
        <div className="rounded-[2.25rem] bg-[#102D19] px-6 py-12 text-center text-white shadow-xl sm:px-10">
          <h2 className="text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
            What Does an Extra {sym}1 a Day Get You?
          </h2>
          <div className="mx-auto mt-8 grid max-w-4xl gap-4 md:grid-cols-3">
            {[
              { pair: "Starter → Growth", price: dailyDiffStr(gDiff, sym), unlock: "AI website chat and voice ordering" },
              { pair: "Growth → Complete", price: dailyDiffStr(cDiff, sym), unlock: "Automated table reservations" },
              { pair: "Starter → Complete", price: dailyDiffStr(scDiff, sym), unlock: "Both website ordering and table bookings" },
            ].map((u) => (
              <div key={u.pair} className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-white/75">{u.pair}</p>
                <p className="mt-2 font-display text-3xl font-semibold text-[#F35C02]">{u.price}</p>
                <p className="mt-1.5 text-xs text-white/80">{u.unlock}</p>
              </div>
            ))}
          </div>
          <p className="mx-auto mt-6 max-w-2xl text-sm text-white/80">
            For less than {sym}2 extra a day, go from AI phone ordering to all three services.
          </p>
          <Button asChild size="lg" className="mt-6 rounded-full bg-[#F35C02] px-8 hover:bg-[#d95202]">
            <Link to={localizePath("/solutions/table-reservations", region)}>
              Explore the Complete Plan <ArrowRight />
            </Link>
          </Button>
          <p className="mt-4 text-[11px] text-white/60">
            Daily equivalents are calculated using 12 monthly subscription payments divided by 365
            days. Subscriptions are billed monthly.
          </p>
        </div>
      </section>

      {/* Section 04 — Transparent Pricing (4 Cards) */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              KNOW WHAT YOU'RE PAYING FOR
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
              Built Around Your Business. <span className="text-primary">Priced for Simplicity.</span>
            </h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { num: "01", title: "Zero Order Commission", text: "Whether you receive your first order or your thousandth, 3onShift takes no percentage of your direct food sales." },
              { num: "02", title: "Zero Booking Commission", text: "Under the Complete plan, accept reservations without paying 3onShift a fee for every guest or booking." },
              { num: "03", title: "No Setup Fee", text: "Get your restaurant started without a separate 3onShift setup or onboarding fee." },
              { num: "04", title: "Predictable Monthly Subscription", text: "Choose a subscription that matches your restaurant's requirements, with clearly defined inclusions and applicable usage charges." },
            ].map((item) => (
              <div key={item.num} className="rounded-3xl border bg-background p-6 shadow-sm">
                <p className="text-xs font-bold text-primary">{item.num}</p>
                <h3 className="mt-2 text-lg font-semibold">{item.title}</h3>
                <p className="mt-2 text-xs leading-6 text-muted-foreground">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 05 — Detailed Plan Comparison */}
      <DetailedComparisonSection region={region} />

      {/* Section 07 — Pricing Model Comparison */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            A SMARTER WAY TO PAY
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            Your Sales Can Grow. <span className="text-primary">Our Commission Stays at Zero.</span>
          </h2>
        </div>
        <p className="mt-8 text-center text-xs text-muted-foreground sm:hidden">
          Swipe sideways to see every column →
        </p>
        <div
          tabIndex={0}
          role="region"
          aria-label="Pricing model comparison table, scrolls sideways"
          className="mt-3 overflow-x-auto rounded-3xl border bg-card shadow-sm focus-visible:outline-2 focus-visible:outline-primary sm:mt-10"
        >
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-6 py-4 font-bold">Feature</th>
                <th className="bg-emerald-50/90 px-5 py-4 font-bold text-[#102D19]">3onShift Complete</th>
                <th className="px-5 py-4 font-bold">Usage-Based AI Providers</th>
                <th className="px-5 py-4 font-bold">Commission-Based Platforms</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[
                ["Pricing model", "Monthly subscription", "Based on usage", "Percentage or transaction fee"],
                ["Subscription price", `${complete.formatted}/month`, "Varies by provider", "Varies by provider"],
                ["Order commission", "0%", "Provider dependent", "May apply"],
                ["Booking commission", "0%", "Provider dependent", "May apply"],
                ["AI phone ordering", "Included", "Depends on product", "Varies"],
                ["AI website ordering", "Included", "Depends on product", "Varies"],
                ["AI table booking", "Included", "Depends on product", "Varies"],
                ["Direct restaurant branding", "Supported", "Provider dependent", "Varies"],
                ["Setup fee", `${sym}0`, "Provider dependent", "Provider dependent"],
              ].map(([feat, ours, usage, comm]) => (
                <tr key={feat}>
                  <td className="px-6 py-3.5 font-medium text-foreground">{feat}</td>
                  <td className="bg-emerald-50/45 px-5 py-3.5 font-semibold text-[#102D19]">{ours}</td>
                  <td className="px-5 py-3.5 text-muted-foreground">{usage}</td>
                  <td className="px-5 py-3.5 text-muted-foreground">{comm}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t px-6 py-3 text-center text-[11px] text-muted-foreground">
            Comparison describes general pricing models. Individual provider features, allowances,
            contracts and charges vary.
          </p>
        </div>
      </section>

      {/* Section 08 — Multiple Locations & Enterprise */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="grid items-center gap-10 rounded-[2.25rem] border bg-card p-8 shadow-sm sm:p-12 lg:grid-cols-2">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-primary">
                <Building2 className="size-3.5" /> FOR GROWING RESTAURANT BRANDS
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
                One Location or One Hundred? <span className="text-primary">Let's Talk.</span>
              </h2>
              <p className="mt-4 text-sm leading-7 text-muted-foreground sm:text-base">
                Running multiple restaurants, franchises or food outlets? Speak with our team about
                bringing AI-powered ordering and reservations across your locations.
              </p>
              <Button asChild size="lg" className="mt-7 rounded-full px-7">
                <Link to={localizePath("/contact", region)} search={{ topic: "multi-venue" }}>
                  Request Custom Pricing <ArrowRight />
                </Link>
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border bg-background p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Designed for
                </p>
                <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                  {[
                    "Restaurant groups",
                    "Franchise networks",
                    "Multi-location cafés",
                    "Cloud kitchen operators",
                    "Hospitality groups",
                    "National & global brands",
                  ].map((x) => (
                    <li key={x} className="flex items-center gap-2">
                      <Check className="size-3 text-success" /> {x}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border bg-background p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Discuss your needs
                </p>
                <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                  {[
                    "Multi-location pricing",
                    "Per-location configurations",
                    "Custom onboarding",
                    "Integration requirements",
                    "Tailored automation",
                    "Dedicated support",
                  ].map((x) => (
                    <li key={x} className="flex items-center gap-2">
                      <Check className="size-3 text-success" /> {x}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 09 — Pricing FAQs */}
      <section className="mx-auto max-w-4xl px-5 py-12 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            CLEAR ANSWERS. CONFIDENT DECISIONS.
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
            Frequently Asked Pricing Questions
          </h2>
        </div>
        <div className="mt-10 divide-y border-y">
          {pricingFaqs.map(([q, a], idx) => (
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

      {/* Section 10 — Final CTA */}
      <section className="px-5 pb-14 sm:px-8 lg:px-10">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#F35C02] px-6 py-10 text-center text-white sm:px-12 sm:py-16">
          <div className="dot-grid absolute inset-0 opacity-15" />
          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/90">
              ONE AI. THREE TASKS. ALWAYS ON SHIFT.
            </p>
            <h2 className="mx-auto mt-4 max-w-3xl text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              Ready to Automate Your Restaurant?
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-white/90">
              Start with the services you need today and expand as your restaurant grows. Plans from{" "}
              {starter.formatted}/month. Zero commission. Zero setup fee.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-[#102D19] px-8 text-white hover:bg-[#102D19]/90"
              >
                <a href="#plans">
                  Choose Your Plan <ArrowRight />
                </a>
              </Button>
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-white px-8 text-[#102D19] hover:bg-white/90"
              >
                <Link to={localizePath("/book", region)}>Book a Free Demo</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
