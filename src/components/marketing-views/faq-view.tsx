import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronRight } from "lucide-react";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { getFaqCategories } from "@/lib/faq-data";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

export function FaqView({ region: propRegion = DEFAULT_REGION }: { region?: RegionConfig }) {
  const region = useResolvedRegion(propRegion);
  const categories = getFaqCategories(region);
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const visibleCategories =
    activeCategory === "all" ? categories : categories.filter((c) => c.id === activeCategory);

  return (
    <PublicLayout region={region}>
      <section className="mx-auto max-w-5xl px-5 pb-14 pt-12 sm:px-8 sm:pt-10 lg:px-10">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            EVERYTHING YOU NEED TO KNOW
          </p>
          <h1 className="mt-3 text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl">
            Your Questions. <span className="text-primary">Answered.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
            From setting up your AI assistant to managing orders, payments and reservations, here’s
            what you need to know about bringing 3onShift into your restaurant.
          </p>
        </div>

        {/* Category filter pills */}
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => setActiveCategory("all")}
            className={cn(
              "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
              activeCategory === "all"
                ? "border-[#102D19] bg-[#102D19] text-white"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            All (30)
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={cn(
                "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
                activeCategory === cat.id
                  ? "border-[#102D19] bg-[#102D19] text-white"
                  : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {cat.title}
            </button>
          ))}
        </div>

        {/* Categorised Accordions */}
        <div className="mt-12 space-y-10">
          {visibleCategories.map((cat) => (
            <div key={cat.id}>
              <h2 className="mb-4 text-xl font-semibold tracking-[-0.6px] text-foreground sm:text-2xl">
                {cat.title}
              </h2>
              <div className="space-y-3">
                {cat.items.map((item) => (
                  <details key={item.id} className="group rounded-2xl border bg-card px-5 py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-foreground">
                      <span>{item.q}</span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
                    </summary>
                    <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.a}</p>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Closing CTA */}
        <div className="mt-14 rounded-3xl border bg-card p-8 text-center shadow-sm sm:p-10">
          <h2 className="text-2xl font-semibold tracking-[-0.6px] sm:text-3xl">
            Still Have Questions?
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">
            Let us show you how 3onShift can work for your restaurant.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="rounded-full px-7">
              <Link to={localizePath("/book", region)}>
                Book a Free Demo <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full px-7">
              <Link to={localizePath("/contact", region)}>
                Contact Our Team <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
