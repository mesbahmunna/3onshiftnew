import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, Check, Loader2 } from "lucide-react";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";
import type { SubscriptionPlanId } from "@/lib/subscription-rules";

const DEMO_EMAIL = "sales@3onshift.com";

const DEMO_AGENDA = [
  "How calls reach your AI assistant while you keep your current number",
  "Your menu, order confirmations and payment options",
  "Website ordering and table bookings, if you need them",
  "Kitchen tickets on your dashboard, POS and hardware compatibility",
  "Staff transfer or callback requests, and booking approval",
  "Plan pricing, included call minutes, SMS, chat and booking limits, and any extra rates",
  "Who pays payment processing fees, setup time and cancellation",
  "Your questions",
] as const;

const DEMO_BOOKING_IFRAME_SRC =
  "https://api.leadconnectorhq.com/widget/booking/kIZ1qLTZf9oTlmGAYQ8c";
const DEMO_BOOKING_IFRAME_ID = "kIZ1qLTZf9oTlmGAYQ8c_1796981283344";
const DEMO_BOOKING_EMBED_SCRIPT = "https://link.msgsndr.com/js/form_embed.js";

function LeadConnectorBookingEmbed() {
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const scriptId = "msgsndr-form-embed-js";
    if (!document.getElementById(scriptId)) {
      const script = document.createElement("script");
      script.id = scriptId;
      script.src = DEMO_BOOKING_EMBED_SCRIPT;
      script.type = "text/javascript";
      script.async = true;
      document.body.appendChild(script);
    }

    const fallbackTimer = window.setTimeout(() => setIsLoaded(true), 8000);
    return () => window.clearTimeout(fallbackTimer);
  }, []);

  return (
    <div className="relative mt-4 min-h-[540px] w-full overflow-hidden rounded-2xl bg-background">
      {!isLoaded && (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/95 p-6 text-center"
          aria-live="polite"
        >
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-sm font-medium text-foreground">Loading booking calendar…</p>
          <p className="text-xs text-muted-foreground">
            Available dates and times will appear in a moment.
          </p>
        </div>
      )}
      <iframe
        src={DEMO_BOOKING_IFRAME_SRC}
        id={DEMO_BOOKING_IFRAME_ID}
        title="Book a 3onShift demo appointment"
        allow="payment"
        onLoad={() => setIsLoaded(true)}
        style={{ width: "100%", minHeight: "540px", border: "none", overflow: "hidden" }}
      />
    </div>
  );
}

export function BookAppointmentView({
  region: propRegion = DEFAULT_REGION,
}: {
  region?: RegionConfig;
  plan?: SubscriptionPlanId | undefined;
}) {
  const region = useResolvedRegion(propRegion);

  return (
    <PublicLayout region={region}>
      <section className="mx-auto max-w-[1100px] px-5 pb-14 pt-12 sm:px-8 sm:pt-10 lg:px-10">
        <div className="text-center">
          <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-xs font-semibold text-primary shadow-sm">
            <CalendarDays className="size-3.5" /> Free personalised demo · {region.name}
          </p>
          <h1 className="mt-4 text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl">
            Book a Free Demo
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
            Pick a date and time below to walk through 3onShift for your {region.countryAdjective}{" "}
            venue. The calendar shows the meeting length and the time zone for each slot.
          </p>
        </div>

        <div className="mx-auto mt-8 max-w-3xl rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
            What we’ll cover, based on your restaurant
          </p>
          <ul className="mt-3 grid gap-2 text-sm text-foreground sm:grid-cols-2">
            {DEMO_AGENDA.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-8 rounded-3xl border bg-card p-5 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
              Select a date &amp; time
            </p>
          </div>

          <LeadConnectorBookingEmbed />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs text-muted-foreground">
            <span>
              Prefer email? Write to{" "}
              <a href={`mailto:${DEMO_EMAIL}`} className="font-semibold text-primary hover:underline">
                {DEMO_EMAIL}
              </a>{" "}
              with your restaurant name and a few times that suit you.
            </span>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline" className="rounded-full">
                <Link to={localizePath("/contact", region)} search={{ topic: "demo" }}>
                  Contact us <ArrowRight className="size-3.5" />
                </Link>
              </Button>
              <Button asChild size="sm" variant="ghost" className="rounded-full">
                <Link to="/auth" search={{ mode: "sign-in" }}>
                  Existing client? Sign in
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
