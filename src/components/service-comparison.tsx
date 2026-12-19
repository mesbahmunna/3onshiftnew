import { Check, X } from "lucide-react";
import type { RegionConfig } from "@/lib/regions";

const COMPARISON_ROWS: { without: string; withLead: string; withRest: string }[] = [
  {
    without: "Missed calls can mean lost orders",
    withLead: "AI answers calls",
    withRest: "around the clock",
  },
  {
    without: "Staff constantly interrupted during service",
    withLead: "Your team stays focused",
    withRest: "on customers",
  },
  {
    without: "Customers waiting on hold",
    withLead: "Handle multiple calls",
    withRest: "simultaneously",
  },
  {
    without: "Repetitive menu and pricing enquiries",
    withLead: "Instant AI-powered",
    withRest: "responses",
  },
  {
    without: "Website visitors leave without ordering",
    withLead: "Turn website conversations",
    withRest: "into direct orders",
  },
  {
    without: "Missed opportunities to upsell",
    withLead: "Automatically recommend",
    withRest: "specials and add-ons",
  },
  {
    without: "Third-party platforms charging commissions",
    withLead: "0% commission",
    withRest: "on direct orders",
  },
  {
    without: "Time-consuming manual reservations",
    withLead: "Automated table bookings",
    withRest: "and confirmations",
  },
  {
    without: "Language barriers with customers",
    withLead: "Serve customers in",
    withRest: "12 languages",
  },
  {
    without: "Additional staffing pressure during peak hours",
    withLead: "AI supports your team",
    withRest: "during busy periods",
  },
  {
    without: "Limited customer service outside trading hours",
    withLead: "24/7 customer",
    withRest: "assistance",
  },
];

const VALUE_HIGHLIGHTS = [
  { value: "0%", label: "Order Commission" },
  { value: "24/7", label: "AI Availability" },
  { value: "12", label: "Languages Supported" },
  { value: "3 in 1", label: "One AI Platform" },
];

export function ServiceComparisonSection({ region: _region }: { region: RegionConfig }) {
  return (
    <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-10 lg:py-24">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          THE 3ONSHIFT ADVANTAGE
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          More Orders. Less Workload.
          <span className="block text-primary">Smarter Business.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
          Imagine a restaurant where calls are answered, orders are taken and tables are booked
          automatically, even during your busiest hours. With 3onShift, your team can focus on
          delivering great food and exceptional hospitality.
        </p>
      </div>

      {/* Comparison Table */}
      <div className="mt-12">
        <h3 className="mb-4 text-center text-lg font-semibold text-foreground sm:text-xl">
          See the Difference
        </h3>

        {/* Desktop 2-column table */}
        <div className="hidden overflow-hidden rounded-3xl border bg-card shadow-sm md:block">
          <div className="grid grid-cols-2 border-b text-sm font-bold">
            <div className="flex items-center gap-2 bg-muted/60 px-6 py-4 text-muted-foreground">
              <X className="size-4 text-destructive" /> Without 3onShift
            </div>
            <div className="flex items-center gap-2 bg-emerald-50/80 px-6 py-4 text-[#102D19]">
              <Check className="size-4 text-success" /> With 3onShift
            </div>
          </div>
          <div className="divide-y">
            {COMPARISON_ROWS.map((row) => (
              <div key={row.without} className="grid grid-cols-2 text-[15px] leading-6">
                <div className="flex items-center gap-3 bg-muted/30 px-6 py-4 text-muted-foreground">
                  <X className="size-4 shrink-0 text-destructive" />
                  <span>{row.without}</span>
                </div>
                <div className="flex items-center gap-3 bg-emerald-50/45 px-6 py-4 text-foreground">
                  <Check className="size-4 shrink-0 text-success" />
                  <span>
                    <strong className="font-semibold text-[#102D19]">{row.withLead}</strong>{" "}
                    {row.withRest}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Mobile paired layout: problem immediately followed by solution */}
        <div className="space-y-3 md:hidden">
          {COMPARISON_ROWS.map((row) => (
            <div key={row.without} className="overflow-hidden rounded-2xl border shadow-sm">
              <div className="flex items-center gap-2.5 bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                <X className="size-4 shrink-0 text-destructive" />
                <span>{row.without}</span>
              </div>
              <div className="flex items-center gap-2.5 border-t bg-emerald-50/55 px-4 py-3 text-sm text-foreground">
                <Check className="size-4 shrink-0 text-success" />
                <span>
                  <strong className="font-semibold text-[#102D19]">{row.withLead}</strong>{" "}
                  {row.withRest}
                </span>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Features and availability may vary by plan and restaurant settings. Orders and
          reservations are subject to your configured trading hours and availability.
        </p>
      </div>

      {/* Value Highlight Strip */}
      <div className="mt-10 rounded-3xl bg-[#102D19] px-6 py-8 text-white shadow-lg sm:px-10">
        <div className="grid grid-cols-2 gap-6 text-center md:grid-cols-4">
          {VALUE_HIGHLIGHTS.map((item) => (
            <div key={item.label}>
              <p className="font-display text-3xl font-semibold text-[#F35C02] sm:text-4xl">
                {item.value}
              </p>
              <p className="mt-1 text-xs font-medium uppercase tracking-wider text-white/80">
                {item.label}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-5 text-center text-[11px] text-white/60">
          Multilingual support and simultaneous call capabilities vary by plan and configuration.
        </p>
      </div>
    </section>
  );
}
