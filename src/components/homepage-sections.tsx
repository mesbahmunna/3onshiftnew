import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  AudioLines,
  CalendarDays,
  Check,
  Clock3,
  CreditCard,
  Globe,
  Headphones,
  LoaderCircle,
  MessageSquare,
  Mic,
  Monitor,
  Palette,
  PhoneCall,
  PhoneForwarded,
  Printer,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Square,
  TrendingUp,
  UtensilsCrossed,
  Volume2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePublicVoicePlayer } from "@/hooks/use-public-voice-player";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";
import {
  PUBLIC_CUISINE_VOICE_SCRIPTS,
  type PublicAuAgentVoiceId,
} from "@/lib/voice-config";

/** Section 2: Smooth scannable horizontal marquee ticker. */
export function ValueMarqueeSection({ region = DEFAULT_REGION }: { region?: RegionConfig }) {
  const tickerItems = [
    "0% Order Commission",
    `${region.currencySymbol}0 Setup Fee`,
    `Monthly ${region.currency} Pricing`,
    "Unlimited Simultaneous Callers",
    `${region.voiceAccentLabel} + 11 Languages`,
    "Verified SMS Payment Links",
    "Keep Your Existing Phone Number",
    "Launch in ~10 Minutes",
  ];
  return (
    <section
      aria-label="Key platform highlights"
      className="overflow-hidden border-t bg-sidebar py-3.5 text-sidebar-foreground"
    >
      <div className="marquee-track flex items-center gap-8 whitespace-nowrap px-4 text-xs font-semibold tracking-wide">
        {[...tickerItems, ...tickerItems].map((item, idx) => (
          <span key={idx} className="inline-flex items-center gap-3">
            <span className="size-1.5 rounded-full bg-primary" />
            <span>{item}</span>
          </span>
        ))}
      </div>
    </section>
  );
}

/** Section 5: Rush-hour trade-off & 30% delivery app commission comparison. */
export function RushHourComparisonSection({ region = DEFAULT_REGION }: { region?: RegionConfig }) {
  return (
    <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          During Friday rush, you can’t do both
        </p>
        <h2 className="mt-3 text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Serve guests in front of you. Keep every dollar instead of paying 30% app fees.
        </h2>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <article className="flex flex-col justify-between rounded-3xl border bg-card p-7 shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <PhoneCall className="size-3.5" /> Concurrent call handling
            </span>
            <h3 className="mt-5 text-2xl font-semibold tracking-tight">
              A single staff handset answers one call at a time. 3onShift answers everyone at once.
            </h3>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              When two or five hungry callers ring during dinner service, no one hears engaged
              tones or voicemail — and tricky enquiries or VIPs still transfer cleanly to your team.
            </p>
          </div>
          <div className="mt-7 grid grid-cols-1 gap-3 rounded-2xl border bg-muted/40 p-4 text-xs sm:grid-cols-2">
            <div className="rounded-xl border bg-card p-3.5">
              <p className="font-semibold text-muted-foreground">Front counter handset</p>
              <p className="mt-1 font-display text-2xl font-semibold text-destructive">1 caller</p>
              <p className="mt-1 text-muted-foreground">Callers hang up during rush</p>
            </div>
            <div className="rounded-xl border border-primary/30 bg-card p-3.5">
              <p className="font-semibold text-primary">3onShift reception</p>
              <p className="mt-1 font-display text-2xl font-semibold text-success">Unlimited</p>
              <p className="mt-1 text-muted-foreground">Answered first ring, 24/7</p>
            </div>
          </div>
        </article>

        <article className="flex flex-col justify-between rounded-3xl border bg-sidebar p-7 text-sidebar-foreground shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success/20 px-3 py-1 text-xs font-semibold text-success-foreground">
              <TrendingUp className="size-3.5 text-success" /> Zero order commission
            </span>
            <h3 className="mt-5 text-2xl font-semibold tracking-tight">
              Keep the 30% delivery apps take — and confirm payment by SMS before firing the grill.
            </h3>
            <p className="mt-3 text-sm leading-6 text-sidebar-foreground/70">
              Third-party marketplaces skim up to 30% per order. 3onShift sends direct{" "}
              {region.pickupWord} &amp; delivery guests an instant Stripe SMS payment link and marks
              orders paid automatically.
            </p>
          </div>
          <div className="mt-7 space-y-3 rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-sidebar-foreground/75">Delivery marketplaces</span>
              <span className="rounded-full bg-destructive/20 px-2.5 py-0.5 text-xs font-bold text-destructive-foreground">
                −30% per order
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-sidebar-border pt-3">
              <span className="font-semibold">3onShift direct phone &amp; web orders</span>
              <span className="rounded-full bg-success px-2.5 py-0.5 text-xs font-bold text-success-foreground">
                0% commission
              </span>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}

/** Combined restaurant features. */
export function FeaturesSection({ region = DEFAULT_REGION }: { region?: RegionConfig }) {
  const [showAllMobile, setShowAllMobile] = useState(false);

  const features = [
    {
      icon: PhoneCall,
      title: "Simultaneous Call Handling",
      text: "Handle multiple customer calls at the same time, even during your busiest hours, reducing missed orders and customer waiting times.",
    },
    {
      icon: PhoneForwarded,
      title: "Keep Your Existing Number",
      text: "Continue using the phone number your customers already know. Simply forward your calls to 3onShift or choose an available local number.",
    },
    {
      icon: Globe,
      title: "Multilingual AI Support",
      text: "Welcome customers in their preferred language with support for 12 languages, helping you serve a wider community.",
    },
    {
      icon: UtensilsCrossed,
      title: "Smart Menu Management",
      text: "Upload your menu using a PDF or image. Manage prices, availability and sold-out items from one place across phone and website ordering.",
    },
    {
      icon: CreditCard,
      title: "Automated Payment Collection",
      text: "Send customers an itemised order summary and secure payment link automatically. Track payment status directly from your dashboard.",
    },
    {
      icon: ShoppingCart,
      title: "Intelligent Upselling",
      text: "Encourage larger orders by automatically recommending complementary dishes, drinks, add-ons and special offers based on your menu.",
    },
    {
      icon: Mic,
      title: "Personalise Your AI",
      text: "Give your AI assistant a name, select its voice and customise its greeting to reflect your restaurant's brand and personality.",
    },
    {
      icon: Printer,
      title: "Automated Kitchen Orders",
      text: "Send confirmed orders directly to your kitchen printer, tablet or computer, reducing manual entry and simplifying order management.",
    },
    {
      icon: CalendarDays,
      title: "Smart Reservation Management",
      text: "Manage table availability, booking times, guest capacity, trading hours and holiday schedules from one central calendar.",
    },
    {
      icon: Monitor,
      title: "Centralised Restaurant Dashboard",
      text: "Monitor incoming orders, payments, reservations and customer requests from one easy-to-use dashboard, with real-time updates and notifications.",
    },
    {
      icon: Headphones,
      title: "Seamless Human Handover",
      text: "Keep your team involved when needed. Direct complex enquiries, special requests and sensitive dietary questions to a staff member for personal assistance.",
    },
    {
      icon: Palette,
      title: "Your Brand, Your Experience",
      text: "Customise your website ordering experience with your restaurant's colours, branding and identity, giving customers a consistent experience when ordering directly.",
    },
  ];

  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="mx-auto max-w-7xl scroll-mt-20 px-5 py-14 sm:px-8 lg:px-10"
    >
      <div className="rounded-[2rem] border border-white/10 bg-[#102D19] p-6 text-white sm:p-10 lg:p-12">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#F35C02]">
            POWERFUL FEATURES
          </p>
          <h2
            id="features-heading"
            className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] text-white sm:text-5xl"
          >
            One Intelligent Platform.
            <span className="block italic text-[#F35C02]">Complete Restaurant Control.</span>
          </h2>
          <p className="mt-4 text-sm leading-6 text-white/80 sm:text-base">
            From managing your menu to collecting payments and coordinating with your kitchen,
            3onShift brings intelligent automation into your everyday operations. You stay in
            control while AI handles the repetitive work.
          </p>
        </div>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(({ icon: Icon, title, text }, idx) => (
          <article
            key={title}
            className={cn(
              "flex h-full flex-col rounded-3xl border bg-card p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg",
              idx >= 6 && !showAllMobile && "hidden sm:flex",
            )}
          >
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Icon className="size-6" aria-hidden="true" />
            </span>
            <h3 className="mt-5 font-sans text-xl font-semibold tracking-tight text-foreground">
              {title}
            </h3>
            <p className="mt-2.5 text-sm leading-6 text-muted-foreground">{text}</p>
          </article>
        ))}
      </div>

      {/* Mobile View All Toggle */}
      <div className="mt-6 flex justify-center sm:hidden">
        <Button
          type="button"
          variant="outline"
          className="rounded-full px-6"
          onClick={() => setShowAllMobile((v) => !v)}
        >
          {showAllMobile ? "Show fewer features" : "View All Features"}
        </Button>
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        Features depend on your selected plan and restaurant settings.
      </p>
    </section>
  );
}

const CUISINE_DEMOS = [
  {
    id: "pizza",
    label: "Pizza",
    venue: "Tony’s Woodfire",
    phoneQuote:
      "Thanks for calling Tony’s Woodfire! Are you calling for pickup or delivery tonight, or would you like to book a table? Our gluten-free bases and extra buffalo mozzarella are ready to add.",
    chatQuote: "Two Large Margherita pizzas & Garlic Bread — ready for pickup in 18 mins ($49.00).",
    bookingNote: "Fri 7:30 PM · 4 Guests · Woodfire Room",
  },
  {
    id: "thai",
    label: "Thai",
    venue: "Siam Lotus Kitchen",
    phoneQuote:
      "Thanks for calling Siam Lotus Kitchen! Would you like mild, medium or hot on your Pad Thai, and should I note any peanut or shellfish allergies for our kitchen?",
    chatQuote: "Green Curry Chicken + Steamed Jasmine Rice for delivery to 3065 ($31.50 incl. delivery).",
    bookingNote: "Sat 6:45 PM · 2 Guests · Verified via SMS",
  },
  {
    id: "indian",
    label: "Indian",
    venue: "Saffron Curry House",
    phoneQuote:
      "Welcome to Saffron Curry House! I can take your Butter Chicken and garlic naan order straight away, confirm your spice level, and text your payment link.",
    chatQuote: "Butter Chicken, Lamb Rogan Josh & 2 Garlic Naan — pickup confirmed for 7:00 PM.",
    bookingNote: "Fri 8:00 PM · 6 Guests · Allergy note logged",
  },
  {
    id: "italian",
    label: "Italian",
    venue: "Fiori Cucina",
    phoneQuote:
      "Thanks for calling Fiori Cucina! I can book a table in our main dining room for 7:30 PM or take a fresh pasta pickup order right from tonight’s menu.",
    chatQuote: "1× Truffle Fettuccine + 1× Tiramisu — payment link sent to your mobile.",
    bookingNote: "Sun 12:30 PM · 4 Guests · Lunch Seating",
  },
  {
    id: "fishchips",
    label: "Fish & Chips",
    venue: "Bayside Charcoal & Flake",
    phoneQuote:
      "Thanks for calling Bayside! Would you like grilled or battered flake, chicken salt on the chips, and tomato or tartare sauce on the side?",
    chatQuote: "Family Pack + 4 Potato Cakes — paid online, ready at the counter in 15 mins.",
    bookingNote: "Pickup Queue · Auto-printed to fryer station",
  },
  {
    id: "burgers",
    label: "Burgers",
    venue: "Smash Lane",
    phoneQuote:
      "Hey there, Smash Lane speaking! Want to double the brisket patty, swap to loaded fries, and pay by SMS so you skip the queue?",
    chatQuote: "2× Classic Smash Meals + 1× Vegan Burger — ready in 14 minutes.",
    bookingNote: "Sat 7:00 PM · 4 Guests · Booth Seating",
  },
] as const;

/** Section 8: Ungated interactive cuisine selector using exact 3onShift AI receptionist voices. */
export function CuisineVoicePreviewSection({ region = DEFAULT_REGION }: { region?: RegionConfig }) {
  const [selectedId, setSelectedId] = useState<(typeof CUISINE_DEMOS)[number]["id"]>("pizza");
  const [selectedVoice, setSelectedVoice] = useState<PublicAuAgentVoiceId>(region.defaultVoiceId);
  const voicePlayer = usePublicVoicePlayer();

  useEffect(() => {
    voicePlayer.stop();
    setSelectedVoice(region.defaultVoiceId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region.defaultVoiceId]);

  const active = CUISINE_DEMOS.find((c) => c.id === selectedId) ?? CUISINE_DEMOS[0];
  const phoneQuote = PUBLIC_CUISINE_VOICE_SCRIPTS[`homepage:${active.id}`];

  return (
    <section id="cuisine-preview" className="border-y bg-sidebar py-14 text-sidebar-foreground">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            Instant preview · No form required
          </p>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl">
            Pick a cuisine. Hear how 3onShift answers your guests.
          </h2>
          <p className="mt-4 text-sm leading-6 text-sidebar-foreground/70 sm:text-base">
            No sales gate or callback needed — test your {region.voiceAccentLabel} receptionist
            voice below, then upload your real menu in 4 guided steps.
          </p>
        </div>

        <div className="mt-8 flex flex-wrap gap-2">
          {CUISINE_DEMOS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                voicePlayer.stop();
                setSelectedId(item.id);
              }}
              className={cn(
                "rounded-full border px-4 py-2 text-xs font-semibold transition-colors sm:text-sm",
                selectedId === item.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-sidebar-border bg-sidebar-accent/50 text-sidebar-foreground/80 hover:bg-sidebar-accent",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-3xl border border-sidebar-border bg-sidebar-accent/55 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-xl bg-primary/20 text-primary">
                  <AudioLines className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                    AI Phone Receptionist · {active.venue}
                  </p>
                  <p className="text-xs text-sidebar-foreground/65">
                    Live 3onShift {region.voiceAccentLabel} voice
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex rounded-full border border-sidebar-border bg-sidebar p-0.5 text-[11px] font-semibold"
                  role="group"
                  aria-label="Receptionist voice preset"
                >
                  {region.voiceOptions.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        voicePlayer.stop();
                        setSelectedVoice(v.id);
                      }}
                      className={cn(
                        "rounded-full px-2.5 py-1 transition-colors",
                        selectedVoice === v.id
                          ? "bg-primary text-primary-foreground"
                          : "text-sidebar-foreground/75 hover:text-white",
                      )}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={voicePlayer.status === "playing" ? "secondary" : "default"}
                  disabled={voicePlayer.status === "loading"}
                  onClick={() => voicePlayer.toggle(`homepage:${active.id}`, selectedVoice)}
                  className="rounded-full"
                >
                  {voicePlayer.status === "loading" ? (
                    <>
                      <LoaderCircle className="size-3.5 animate-spin" /> Loading voice…
                    </>
                  ) : voicePlayer.status === "playing" ? (
                    <>
                      <Square className="size-3.5" /> Stop sample
                    </>
                  ) : (
                    <>
                      <Volume2 className="size-3.5" /> Play greeting sample
                    </>
                  )}
                </Button>
              </div>
            </div>

            <blockquote className="mt-6 rounded-2xl border border-sidebar-border bg-sidebar p-5 text-base leading-7 text-sidebar-foreground">
              “{phoneQuote}”
            </blockquote>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-3xl border border-sidebar-border bg-sidebar-accent/40 p-6">
            <div>
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                <MessageSquare className="size-3.5" /> Website Chat &amp; Talk Widget
              </p>
              <p className="mt-2 rounded-xl border border-sidebar-border bg-sidebar px-4 py-3 text-sm text-sidebar-foreground/90">
                {active.chatQuote}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-success">
                <CalendarDays className="size-3.5" /> Table Reservations &amp; Kitchen Sync
              </p>
              <p className="mt-2 rounded-xl border border-sidebar-border bg-sidebar px-4 py-3 text-sm text-sidebar-foreground/90">
                {active.bookingNote}
              </p>
            </div>
            <Button asChild variant="outline" className="w-full rounded-full border-sidebar-border bg-transparent text-sidebar-foreground hover:bg-sidebar-accent">
              <Link to={localizePath("/book", region)}>
                Book an appointment <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Section 9: 10-minute self-serve setup vs 14-day agency onboarding. */
export function SetupComparisonSection({ region = DEFAULT_REGION }: { region?: RegionConfig }) {
  const { starter, growth, complete } = region.plans;
  return (
    <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Go live today</p>
        <h2 className="mt-3 text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Launch in 4 guided steps — not two weeks of sales calls.
        </h2>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <article className="rounded-3xl border bg-muted/40 p-7">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Traditional hourly AI agencies
          </p>
          <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
            {[
              "Wait for a sales call & book a walkthrough first",
              "Pay an undisclosed one-off setup fee before starting",
              "Wait 7–14 days for manual menu entry by analysts",
              "Open-hour call meter that rises every busy weekend",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <X className="mt-0.5 size-4 shrink-0 text-destructive" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className="rounded-3xl border-2 border-primary/40 bg-card p-7 shadow-md">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            3onShift Self-Serve Setup ({region.name})
          </p>
          <ul className="mt-5 space-y-3 text-sm text-foreground">
            {[
              `Autofill address, ${region.timezoneBadge} hours & timezone in 1 click`,
              `${region.currencySymbol}0 setup fee — start onboarding after your appointment`,
              "AI extracts your PDF/photo menu items, extras & prices in minutes",
              `Monthly plans (${starter.shortFormatted} / ${growth.shortFormatted} / ${complete.formatted} ${region.taxLabel}) · 0% commission`,
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                <span className="font-medium">{line}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}
