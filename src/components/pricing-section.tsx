import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronDown, Minus, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { localizePath, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

function dailyCost(amount: number, symbol: string): string {
  return `${symbol}${((amount * 12) / 365).toFixed(2)}`;
}

export const PRICING_USAGE_NOTE =
  "Prices are per restaurant location. Payment processing fees and usage charges may apply. Ask about included call minutes, SMS and any additional rates at your demo.";

export function PricingFeesSection({ region }: { region: RegionConfig }) {
  const sym = region.currencySymbol;
  const items = [
    {
      title: "Subscription",
      text: `One monthly subscription per restaurant location, from ${region.plans.starter.formatted} (${region.taxLabel}). Each extra location needs its own subscription.`,
    },
    {
      title: "Setup",
      text: `${sym}0 3onShift setup fee on the standard plans. Setup time depends on your menu and phone arrangement, so we confirm it at your demo.`,
    },
    {
      title: "Order commission",
      text: "0%. 3onShift takes no percentage of your orders or bookings.",
    },
    {
      title: "Payment processing",
      text: "Card payments made through an SMS payment link carry the payment provider’s processing fees. These are separate from commission, and we confirm who pays them at your demo.",
    },
    {
      title: "Usage",
      text: "Call minutes and SMS are usage. Included amounts, any extra rates, and chat and booking limits are confirmed at your demo before you start.",
    },
  ];
  return (
    <section id="fees" className="mx-auto max-w-7xl scroll-mt-24 px-5 pb-20 sm:px-8 lg:px-10">
      <div className="rounded-[2.25rem] border bg-card p-6 shadow-sm sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Fees explained</p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
          What you pay, and what to confirm.
        </h2>
        <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {items.map((item) => (
            <div key={item.title} className="min-w-0 rounded-2xl border bg-background p-4">
              <dt className="text-sm font-semibold text-foreground">{item.title}</dt>
              <dd className="mt-2 text-xs leading-5 text-muted-foreground">{item.text}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 rounded-2xl border bg-background p-5">
            <h3 className="text-sm font-semibold text-foreground">How call minutes add up</h3>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-muted-foreground">
              <li>
                <strong className="text-foreground">600 minutes a month:</strong> 10 two-minute
                calls a day × 30 days.
              </li>
              <li>
                <strong className="text-foreground">6,000 minutes a month:</strong> 100 two-minute
                calls a day × 30 days.
              </li>
            </ul>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              These are worked examples to help you estimate your volume. They are not included
              allowances or charges.
            </p>
          </div>
          <div className="min-w-0 rounded-2xl border bg-background p-5">
            <h3 className="text-sm font-semibold text-foreground">Confirm at your demo</h3>
            <ul className="mt-3 grid gap-x-4 gap-y-1.5 text-sm leading-6 text-muted-foreground sm:grid-cols-2">
              {[
                "Included call minutes",
                "Included SMS",
                "Rates beyond what is included",
                "Chat and booking limits",
                "Who pays processing fees",
                "Setup time",
                "Cancellation",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-1 size-3.5 shrink-0 text-success" /> {item}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              Read the{" "}
              <Link to="/refund-policy" className="font-semibold text-primary underline underline-offset-2">
                cancellation and refund terms
              </Link>
              , or{" "}
              <Link
                to={localizePath("/book", region)}
                className="font-semibold text-primary underline underline-offset-2"
              >
                book a free demo
              </Link>{" "}
              to confirm these for your restaurant.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PricingSection({
  region,
  showHeading = true,
  className,
}: {
  region: RegionConfig;
  showHeading?: boolean;
  className?: string;
}) {
  const [compareOpen, setCompareOpen] = useState(false);
  const { starter, growth, complete } = region.plans;
  const growthDiff = growth.amount - starter.amount;
  const completeDiff = complete.amount - growth.amount;
  const approxCompleteDaily = Math.max(1, Math.round(complete.amount / 30));

  const plans = [
    {
      id: "starter",
      name: "STARTER",
      tagline: "AI Phone Ordering",
      price: starter.formatted,
      daily: dailyCost(starter.amount, region.currencySymbol),
      description: "Turn your restaurant's phone into an AI-powered ordering system.",
      leadIn: null as string | null,
      features: [
        "AI-powered phone answering",
        "Automated food ordering",
        "Digital menu management",
        "Specials and add-on recommendations",
        "SMS payment links (when enabled)",
        "Kitchen tickets from the dashboard",
        "0% order commission",
      ],
      upgradeNote: null as string | null,
      featured: false,
    },
    {
      id: "growth",
      name: "GROWTH",
      tagline: "AI Phone + Website Ordering",
      price: growth.formatted,
      daily: dailyCost(growth.amount, region.currencySymbol),
      description: "Turn both your phone and website into direct ordering channels.",
      leadIn: "Everything in Starter, plus",
      features: [
        "AI website ordering (chat + voice)",
        "Website voice ordering",
        "Interactive menu assistance",
        "Pay on pickup where you allow it",
        "Customised website branding",
        "Direct website orders",
        "0% order commission",
      ],
      upgradeNote:
        growthDiff > 0 ? `Just ${region.currencySymbol}${growthDiff} more per month.` : null,
      featured: false,
    },
    {
      id: "complete",
      name: "COMPLETE",
      tagline: "All Three AI Services",
      price: complete.formatted,
      daily: dailyCost(complete.amount, region.currencySymbol),
      description:
        "Bring phone ordering, website ordering and table bookings together in one intelligent platform.",
      leadIn: "Everything in Growth, plus",
      features: [
        "AI table booking",
        "Phone reservations",
        "Website reservations",
        "Real-time table availability",
        "Automatic or staff-approved confirmations",
        "Centralised reservation management",
        "0% booking commission",
      ],
      upgradeNote:
        completeDiff > 0
          ? `Unlock all three services for just ${region.currencySymbol}${completeDiff} more per month.`
          : null,
      featured: true,
    },
  ];

  return (
    <section className={cn("py-12 sm:py-16", className)}>
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {showHeading && (
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              SIMPLE &amp; TRANSPARENT PRICING
            </p>
            <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
              Simple Monthly Plans.
              <span className="block italic text-[#F35C02]">Zero Commission.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
              Choose the AI services your restaurant needs. Automate your orders and bookings
              without paying a percentage of your sales.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> 0% Commission
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> {region.currencySymbol}0 Setup Fee
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> {region.taxLabel}
              </span>
            </div>
          </div>
        )}

        {/* 3 Equal-Width Plan Cards */}
        <div className="mt-12 grid items-stretch gap-6 lg:grid-cols-3">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className={cn(
                "relative flex h-full flex-col rounded-3xl border p-6 shadow-sm transition-all sm:p-8",
                plan.featured
                  ? "border-[#F35C02]/50 bg-[#102D19] text-white shadow-xl"
                  : "bg-card text-foreground hover:border-primary/40",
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
                    "text-xs font-bold uppercase tracking-[0.16em]",
                    plan.featured ? "text-[#F35C02]" : "text-primary",
                  )}
                >
                  {plan.name}
                </p>
                <p
                  className={cn(
                    "mt-1 text-sm font-semibold",
                    plan.featured ? "text-white/90" : "text-muted-foreground",
                  )}
                >
                  {plan.tagline}
                </p>

                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
                    {plan.price}
                  </span>
                  <span
                    className={cn(
                      "text-sm font-medium",
                      plan.featured ? "text-white/70" : "text-muted-foreground",
                    )}
                  >
                    /month
                  </span>
                </div>
                <p
                  className={cn(
                    "mt-1 text-xs font-medium",
                    plan.featured ? "text-[#F35C02]" : "text-muted-foreground",
                  )}
                >
                  Approximately {plan.daily} a day.
                </p>

                <p
                  className={cn(
                    "mt-4 text-sm leading-6",
                    plan.featured ? "text-white/80" : "text-muted-foreground",
                  )}
                >
                  {plan.description}
                </p>

                {plan.leadIn && (
                  <p
                    className={cn(
                      "mt-5 text-xs font-bold uppercase tracking-wider",
                      plan.featured ? "text-white/90" : "text-foreground",
                    )}
                  >
                    {plan.leadIn}
                  </p>
                )}

                <ul className="mt-4 space-y-2.5 text-sm">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check
                        className={cn(
                          "mt-0.5 size-4 shrink-0",
                          plan.featured ? "text-emerald-400" : "text-success",
                        )}
                      />
                      <span className={plan.featured ? "text-white/90" : "text-foreground"}>
                        {feat}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-auto pt-8">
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
                    Book a Free Demo <ArrowRight />
                  </Link>
                </Button>
                <p
                  className={cn(
                    "mt-3 min-h-[18px] text-center text-xs font-medium",
                    plan.featured ? "text-white/75" : "text-muted-foreground",
                  )}
                >
                  {plan.upgradeNote ?? ""}
                </p>
              </div>
            </article>
          ))}
        </div>

        <p className="mx-auto mt-8 max-w-3xl text-center text-xs leading-5 text-muted-foreground">
          {PRICING_USAGE_NOTE}
        </p>

        {/* Expandable Compare All Features Table */}
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setCompareOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full border bg-card px-5 py-2.5 text-xs font-semibold text-foreground shadow-sm transition-colors hover:bg-muted"
            aria-expanded={compareOpen}
          >
            Compare All Features
            <ChevronDown
              className={cn("size-4 transition-transform", compareOpen && "rotate-180")}
            />
          </button>
        </div>

        {compareOpen && (
          <div
            tabIndex={0}
            role="region"
            aria-label="Plan comparison table, scrolls sideways"
            className="mt-6 overflow-x-auto rounded-3xl border bg-card shadow-sm focus-visible:outline-2 focus-visible:outline-primary"
          >
            <p className="border-b px-6 py-2 text-center text-xs text-muted-foreground sm:hidden">
              Swipe sideways to see every plan →
            </p>
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="px-6 py-4 font-bold">Plan</th>
                  <th className="px-6 py-4 font-bold">Starter</th>
                  <th className="px-6 py-4 font-bold">Growth</th>
                  <th className="px-6 py-4 font-bold text-[#102D19]">Complete ⭐</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                <tr>
                  <td className="px-6 py-3.5 font-medium text-muted-foreground">Monthly Price</td>
                  <td className="px-6 py-3.5 font-semibold">{starter.formatted}</td>
                  <td className="px-6 py-3.5 font-semibold">{growth.formatted}</td>
                  <td className="px-6 py-3.5 font-bold text-[#102D19]">{complete.formatted}</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-medium text-muted-foreground">Approx. daily cost</td>
                  <td className="px-6 py-3.5">{dailyCost(starter.amount, region.currencySymbol)}/day</td>
                  <td className="px-6 py-3.5">{dailyCost(growth.amount, region.currencySymbol)}/day</td>
                  <td className="px-6 py-3.5 font-semibold text-[#102D19]">
                    {dailyCost(complete.amount, region.currencySymbol)}/day
                  </td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-medium text-muted-foreground">AI Phone Ordering</td>
                  <td className="px-6 py-3.5"><Check className="size-4 text-success" /></td>
                  <td className="px-6 py-3.5"><Check className="size-4 text-success" /></td>
                  <td className="px-6 py-3.5"><Check className="size-4 text-success" /></td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-medium text-muted-foreground">AI Website Ordering (chat + voice)</td>
                  <td className="px-6 py-3.5"><Minus className="size-4 text-muted-foreground" /></td>
                  <td className="px-6 py-3.5"><Check className="size-4 text-success" /></td>
                  <td className="px-6 py-3.5"><Check className="size-4 text-success" /></td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-medium text-muted-foreground">AI Table Booking</td>
                  <td className="px-6 py-3.5"><Minus className="size-4 text-muted-foreground" /></td>
                  <td className="px-6 py-3.5"><Minus className="size-4 text-muted-foreground" /></td>
                  <td className="px-6 py-3.5"><Check className="size-4 text-success" /></td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-medium text-muted-foreground">0% Commission</td>
                  <td className="px-6 py-3.5"><Check className="size-4 text-success" /></td>
                  <td className="px-6 py-3.5"><Check className="size-4 text-success" /></td>
                  <td className="px-6 py-3.5"><Check className="size-4 text-success" /></td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-medium text-muted-foreground">Setup Fee</td>
                  <td className="px-6 py-3.5">{region.currencySymbol}0</td>
                  <td className="px-6 py-3.5">{region.currencySymbol}0</td>
                  <td className="px-6 py-3.5">{region.currencySymbol}0</td>
                </tr>
              </tbody>
            </table>
            <p className="border-t px-6 py-3 text-center text-xs text-muted-foreground">
              All prices are in {region.currency}, {region.taxLabel}, per restaurant location.
            </p>
          </div>
        )}

        {/* Commercial Closing Statement */}
        <div className="mt-12 rounded-3xl border bg-card p-8 text-center shadow-sm sm:p-10">
          <h3 className="text-2xl font-semibold tracking-[-0.6px] sm:text-3xl">
            Your Entire AI Restaurant Assistant for Around {region.currencySymbol}
            {approxCompleteDaily} a Day.
          </h3>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            Take phone orders, accept website orders and manage table bookings around the clock for
            just {complete.formatted} per month per location. No setup fee and 0% order and booking
            commission.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="rounded-full px-7">
              <Link to={localizePath("/demo", region)}>
                Try AI Live <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full px-7">
              <Link to={localizePath("/book", region)}>
                Book a Free Demo <ArrowRight />
              </Link>
            </Button>
          </div>
          <p className="mx-auto mt-5 max-w-2xl text-[11px] leading-5 text-muted-foreground">
            Daily pricing is calculated using the monthly subscription multiplied by 12 and divided
            by 365. Payment processing fees and applicable usage charges may apply.
          </p>
        </div>
      </div>
    </section>
  );
}
