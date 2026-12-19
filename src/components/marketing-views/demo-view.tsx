import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, MessageSquare, PhoneCall } from "lucide-react";
import { PhoneDemoCard } from "@/components/phone-demo-card";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import {
  MARKETING_DEMO_DISPLAY,
  demoReserveSrc,
  demoWidgetSrc,
  type DemoMode,
} from "@/lib/marketing-demo";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

type DemoChannel = {
  label: string;
  icon: typeof PhoneCall;
  heading: string;
  hint: string;
  exploreLabel: string;
  exploreTo: string;
} & (
  | { id: "phone" }
  | { id: "website" | "booking"; src: string; frameTitle: string; microphone: boolean }
);

const MODES: readonly DemoChannel[] = [
  {
    id: "phone",
    label: "Phone call",
    icon: PhoneCall,
    heading: "Call our AI and experience it yourself",
    hint: "Call the demo number directly to hear how 3onShift answers, helps with the menu and handles requests.",
    exploreLabel: "Explore AI Phone Ordering",
    exploreTo: "/solutions/ai-phone-receptionist",
  },
  {
    id: "website",
    label: "Website Wizard",
    icon: MessageSquare,
    heading: "Order by chat, the way guests do on your website",
    hint: "Type a message to ask about the menu or build a sample order. You can switch to Talk inside the panel if you prefer to speak.",
    src: demoWidgetSrc("chat"),
    frameTitle: "Live sample: chat with the AI at a demo restaurant",
    microphone: true,
    exploreLabel: "Explore AI Website Ordering",
    exploreTo: "/solutions/website-widget",
  },
  {
    id: "booking",
    label: "Table booking",
    icon: CalendarDays,
    heading: "Book a table on the booking calendar",
    hint: "Choose a party size, date and time to see the booking steps your guests would follow.",
    src: demoReserveSrc(),
    frameTitle: "Live sample: table booking calendar for a demo restaurant",
    microphone: false,
    exploreLabel: "Explore AI Table Booking",
    exploreTo: "/solutions/table-reservations",
  },
];

export function DemoView({
  region: propRegion = DEFAULT_REGION,
  mode,
}: {
  region?: RegionConfig;
  mode?: DemoMode | undefined;
}) {
  const region = useResolvedRegion(propRegion);
  const active = MODES.find((item) => item.id === mode) ?? MODES[0]!;

  return (
    <PublicLayout region={region}>
      <section className="mx-auto max-w-5xl px-5 pb-8 pt-10 text-center sm:px-8 sm:pt-14">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Try AI live</p>
        <h1 className="mt-3 text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Try 3onShift yourself.
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          Pick a channel and talk to our AI at {MARKETING_DEMO_DISPLAY.name}. This is a sample you
          can try right now; nothing starts until you choose to.
        </p>
      </section>

      <section id="try" className="mx-auto max-w-5xl scroll-mt-24 px-5 pb-16 sm:px-8">
        <div
          role="tablist"
          aria-label="Choose what to try"
          className="mx-auto grid max-w-xl grid-cols-3 gap-1 rounded-2xl border bg-card p-1 shadow-sm"
        >
          {MODES.map((item) => {
            const Icon = item.icon;
            const selected = item.id === active.id;
            return (
              <Link
                key={item.id}
                to={localizePath("/demo", region)}
                search={{ mode: item.id }}
                replace
                resetScroll={false}
                role="tab"
                id={`demo-tab-${item.id}`}
                aria-selected={selected}
                aria-controls="demo-panel"
                className={cn(
                  "inline-flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition-colors sm:text-sm",
                  selected
                    ? "bg-[#102D19] text-white"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="hidden size-4 shrink-0 sm:block" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        <div
          id="demo-panel"
          role="tabpanel"
          aria-labelledby={`demo-tab-${active.id}`}
          className="mt-6 rounded-[2rem] border bg-card p-4 shadow-xl sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 px-1">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{active.heading}</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
                {active.hint}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              Live sample · demo restaurant
            </span>
          </div>

          {active.id === "phone" ? (
            <PhoneDemoCard />
          ) : (
            <iframe
              key={active.id}
              src={active.src}
              title={active.frameTitle}
              loading="lazy"
              {...(active.microphone ? { allow: "microphone" } : {})}
              className="mt-4 h-[min(640px,78svh)] min-h-[460px] w-full rounded-2xl border bg-background"
            />
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <Link
              to={localizePath(active.exploreTo, region)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              {active.exploreLabel} <ArrowRight className="size-3.5" />
            </Link>
            <Button asChild className="rounded-full px-6">
              <Link to={localizePath("/book", region)}>
                Book a Free Demo <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>

        <p className="mx-auto mt-6 max-w-2xl text-center text-sm leading-6 text-muted-foreground">
          Want to see it with your own menu, hours and phone number? Book a free demo to schedule a
          walkthrough with our team.
        </p>
      </section>
    </PublicLayout>
  );
}
