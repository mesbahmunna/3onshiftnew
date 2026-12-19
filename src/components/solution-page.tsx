import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, X } from "lucide-react";
import { PublicLayout } from "@/components/public-layout";
import { SolutionInteractiveDemo } from "@/components/solution-interactive-demos";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { findSolutionBySlug, SOLUTIONS, type SolutionSlug } from "@/lib/marketing-data";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";
import { getPlanById, SERVICE_REQUIRED_PLAN, type SubscriptionService } from "@/lib/subscription-rules";

const SLUG_TO_SERVICE: Record<SolutionSlug, SubscriptionService> = {
  "ai-phone-receptionist": "phone_orders",
  "website-widget": "website_widget",
  "table-reservations": "reservations",
};

export function SolutionPageTemplate({
  slug,
  preview,
  region: propRegion = DEFAULT_REGION,
}: {
  slug: SolutionSlug;
  preview: ReactNode;
  region?: RegionConfig;
}) {
  const region = useResolvedRegion(propRegion);
  const solution = findSolutionBySlug(slug)!;
  const requiredPlan = getPlanById(SERVICE_REQUIRED_PLAN[SLUG_TO_SERVICE[slug]]);
  const planPricing = region.plans[requiredPlan.id];
  const relatedSolutions = solution.related
    .map((id) => findSolutionBySlug(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const localizeCopy = (text: string) =>
    text
      .replaceAll("$159 AUD", region.plans.complete.formatted)
      .replaceAll("Australian", region.countryAdjective)
      .replaceAll("AU line", `${region.shortLabel} line`)
      .replaceAll("AUD", region.currency)
      .replaceAll("postcodes", `${region.postalWord}s`)
      .replaceAll("postcode", region.postalWord)
      .replaceAll("pickup", region.pickupWord)
      .replaceAll("$0", `${region.currencySymbol}0`);

  return (
    <PublicLayout region={region}>
      <section className="relative mx-auto max-w-7xl px-5 pb-20 pt-12 sm:px-8 sm:pt-16 lg:px-10">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="max-w-2xl">
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-sm">
                <span className="size-2 rounded-full bg-primary" /> {solution.eyebrow} · {region.name}
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1.5 text-xs font-semibold text-success">
                Included in {requiredPlan.name} · {planPricing.formatted}/mo · 0% commission
              </div>
            </div>
            <h1 className="text-balance text-4xl font-semibold leading-[1.03] tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              {solution.heroTitle}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
              {localizeCopy(solution.heroSubtitle)}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="rounded-full px-6">
                <Link
                  to={localizePath("/book", region)}
                  search={{ plan: requiredPlan.id }}
                >
                  Book a demo <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-6">
                <Link to={localizePath("/pricing", region)}>
                  View pricing
                </Link>
              </Button>
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              <Check className="size-3.5 text-success" /> Monthly {region.currency} price{" "}
              {region.taxLabel} · {region.currencySymbol}0 setup fee · Launch in ~10 minutes.
            </p>
          </div>

          <div>{preview}</div>
        </div>
      </section>

      <section className="border-y bg-card">
        <div className="mx-auto grid max-w-7xl grid-cols-1 divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {solution.metrics.map((metric) => (
            <div key={metric.label} className="px-6 py-7 text-center sm:py-8">
              <p className="font-display text-3xl font-semibold text-primary">{metric.value}</p>
              <p className="mt-1 text-xs font-medium text-muted-foreground sm:text-sm">
                {localizeCopy(metric.label)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 pt-20 sm:px-8 lg:px-10">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            Before vs. with 3onShift
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            {localizeCopy(solution.comparison.heading)}
          </h2>
        </div>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <article className="rounded-3xl border bg-muted/40 p-6">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {localizeCopy(solution.comparison.beforeTitle)}
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
              {solution.comparison.beforePoints.map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <X className="mt-0.5 size-4 shrink-0 text-destructive" />
                  <span>{localizeCopy(pt)}</span>
                </li>
              ))}
            </ul>
          </article>
          <article className="rounded-3xl border-2 border-primary/35 bg-card p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              {localizeCopy(solution.comparison.afterTitle)}
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-foreground">
              {solution.comparison.afterPoints.map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" />
                  <span className="font-medium">{localizeCopy(pt)}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-10">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Capabilities</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Built for busy hospitality service.
          </h2>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {solution.capabilities.map((cap) => (
            <article key={cap.title} className="rounded-3xl border bg-card p-6 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Check className="size-4" />
                </span>
                <div>
                  <h3 className="font-sans text-lg font-semibold">{localizeCopy(cap.title)}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {localizeCopy(cap.text)}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div id="interactive-demo" className="mt-12 scroll-mt-24">
          <SolutionInteractiveDemo slug={slug} region={region} />
        </div>
      </section>

      <section className="bg-sidebar py-20 text-sidebar-foreground">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Workflow</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            How {solution.title} works end to end
          </h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {solution.workflow.map((item) => (
              <article
                key={item.step}
                className="rounded-3xl border border-sidebar-border bg-sidebar-accent/45 p-6"
              >
                <span className="font-display text-3xl font-medium text-primary">{item.step}</span>
                <h3 className="mt-4 text-xl font-semibold">{localizeCopy(item.title)}</h3>
                <p className="mt-2 text-sm leading-6 text-sidebar-foreground/70">
                  {localizeCopy(item.text)}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-5 pb-20 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            Solution FAQ
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Questions about {solution.title}
          </h2>
        </div>
        <div className="mt-8 divide-y border-y">
          {solution.faqs.map((faq, idx) => (
            <details key={faq.q} open={idx === 0} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-sans text-base font-semibold">
                {localizeCopy(faq.q)}
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full border text-lg font-normal transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 max-w-2xl pr-10 text-sm leading-7 text-muted-foreground">
                {localizeCopy(faq.a)}
              </p>
            </details>
          ))}
        </div>
      </section>

      <section className="px-5 pb-16 sm:px-8 lg:px-10">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-primary px-6 py-14 text-center text-primary-foreground sm:px-12">
          <div className="relative">
            <h2 className="mx-auto max-w-2xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Ready to try {solution.title} for your venue?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm opacity-85">
              Monthly {region.currency} pricing with 0% order commission and a{" "}
              {region.currencySymbol}0 setup fee. Import your menu in minutes and test everything
              before taking live calls.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" variant="secondary" className="rounded-full px-7">
                <Link to={localizePath("/book", region)}>
                  Book a demo <ArrowRight />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="rounded-full border-primary-foreground/30 bg-transparent px-7 text-primary-foreground hover:bg-primary-foreground/10"
              >
                <Link to={localizePath("/pricing", region)}>View pricing</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
