import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { LEGAL_DOCS, LEGAL_LINKS, type LegalSlug } from "@/lib/legal-data";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

export function LegalView({
  slug,
  region: propRegion = DEFAULT_REGION,
}: {
  slug: LegalSlug;
  region?: RegionConfig;
}) {
  const region = useResolvedRegion(propRegion);
  const doc = LEGAL_DOCS[slug];

  return (
    <PublicLayout region={region}>
      <section className="mx-auto max-w-4xl px-5 pb-14 pt-12 sm:px-8 sm:pt-10 lg:px-10">
        <div className="mb-8 flex flex-wrap gap-2">
          {LEGAL_LINKS.map((item) => (
            <Link
              key={item.slug}
              to={item.to}
              className={cn(
                "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
                item.slug === slug
                  ? "border-[#102D19] bg-[#102D19] text-white"
                  : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          Legal &amp; Policies
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.6px] sm:text-5xl">{doc.title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated: {doc.lastUpdated}</p>
        <p className="mt-5 text-base leading-7 text-muted-foreground">{doc.description}</p>

        <div className="mt-10 space-y-8 border-t pt-8">
          {doc.sections.map((section) => (
            <div key={section.heading}>
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                {section.heading}
              </h2>
              <div className="mt-3 space-y-3 text-sm leading-7 text-muted-foreground sm:text-base">
                {section.body.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-12 rounded-3xl border bg-card p-8 text-center shadow-sm">
          <h2 className="text-xl font-semibold">Have a question about this policy?</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Our team is happy to clarify any details about how 3onShift handles your restaurant data
            and billing.
          </p>
          <Button asChild size="lg" className="mt-5 rounded-full px-7">
            <Link to={localizePath("/contact", region)}>
              Contact Us <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </PublicLayout>
  );
}
