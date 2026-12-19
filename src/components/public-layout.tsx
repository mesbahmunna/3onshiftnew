import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Globe,
  MapPin,
  Menu,
  PhoneCall,
  X,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { supabase } from "@/integrations/supabase/client";
import { SOLUTIONS, type SolutionSlug } from "@/lib/marketing-data";
import {
  REGIONS,
  detectSuggestedRegion,
  getRegionFromPathname,
  localizePath,
  stripCountryPrefix,
  type RegionConfig,
} from "@/lib/regions";
import { cn } from "@/lib/utils";

const SOLUTION_ICONS: Record<SolutionSlug, typeof PhoneCall> = {
  "ai-phone-receptionist": PhoneCall,
  "website-widget": Globe,
  "table-reservations": CalendarDays,
};

const GEO_BANNER_DISMISS_KEY = "3onshift:geo-banner-dismissed";

function RegionSuggestionBar({
  region,
  basePath,
}: {
  region: RegionConfig;
  basePath: string;
}) {
  const [suggested, setSuggested] = useState<RegionConfig | null>(null);

  useEffect(() => {
    if (region.code !== "au") {
      setSuggested(null);
      return;
    }
    try {
      if (window.sessionStorage.getItem(GEO_BANNER_DISMISS_KEY) === "1") return;
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const language = navigator.language;
      const match = detectSuggestedRegion({ timeZone, language });
      if (match && match.code !== "au") {
        setSuggested(match);
      }
    } catch {
      // Ignore storage/Intl unavailability.
    }
  }, [region.code]);

  if (!suggested) return null;

  return (
    <div className="border-b bg-sidebar px-4 py-2 text-xs text-sidebar-foreground">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 sm:px-4 lg:px-6">
        <p className="flex flex-wrap items-center gap-2">
          <Globe className="size-3.5 shrink-0 text-primary" />
          <span>
            Viewing <strong>Australia (AUD)</strong>. Looking for{" "}
            <strong>
              3onShift {suggested.name} ({suggested.currencySymbol} {suggested.currency})
            </strong>
            ?
          </span>
          <Link
            to={localizePath(basePath, suggested)}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            Switch to {suggested.name} <ArrowRight className="size-3" />
          </Link>
        </p>
        <button
          type="button"
          aria-label="Dismiss region suggestion"
          onClick={() => {
            try {
              window.sessionStorage.setItem(GEO_BANNER_DISMISS_KEY, "1");
            } catch {
              // Ignore storage unavailability.
            }
            setSuggested(null);
          }}
          className="rounded-md p-1 text-sidebar-foreground/70 hover:bg-white/10 hover:text-white"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export function PublicHeader({ region: propRegion }: { region?: RegionConfig | undefined }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const region = propRegion ?? getRegionFromPathname(pathname);
  const basePath = stripCountryPrefix(pathname);

  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSolutionsOpen, setMobileSolutionsOpen] = useState(true);

  const queryClient = useQueryClient();
  const userQuery = useQuery({
    queryKey: ["auth-user"],
    queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null,
    staleTime: 60_000,
  });

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      queryClient.setQueryData(["auth-user"], session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [queryClient]);

  const isSolutionsActive = basePath === "/solutions" || basePath.startsWith("/solutions/");

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8 lg:px-10">
        <Brand to={localizePath("/", region)} />

        <nav
          className="hidden items-center gap-6 text-sm font-medium lg:flex"
          aria-label="Main navigation"
        >
          <Link
            to={localizePath("/", region)}
            hash="how-it-works"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            How It Works
          </Link>

          <Popover open={solutionsOpen} onOpenChange={setSolutionsOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-expanded={solutionsOpen}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md py-1 outline-none transition-colors hover:text-foreground",
                  isSolutionsActive ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                Solutions{" "}
                <ChevronDown
                  className={cn(
                    "size-3.5 opacity-75 transition-transform",
                    solutionsOpen && "rotate-180",
                  )}
                />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={8} className="w-[340px] rounded-2xl p-2">
              <div className="space-y-0.5">
                {[
                  {
                    slug: "ai-phone-receptionist" as const,
                    to: "/solutions/ai-phone-receptionist",
                    title: "AI Phone Ordering",
                    description: "Answer calls and take food orders automatically.",
                  },
                  {
                    slug: "website-widget" as const,
                    to: "/solutions/website-widget",
                    title: "AI Website Ordering",
                    description: "Chat + voice ordering on your own website.",
                  },
                  {
                    slug: "table-reservations" as const,
                    to: "/solutions/table-reservations",
                    title: "AI Table Booking",
                    description: "Automate table reservations and confirmations.",
                  },
                ].map((item) => {
                  const Icon = SOLUTION_ICONS[item.slug];
                  return (
                    <Link
                      key={item.slug}
                      to={localizePath(item.to, region)}
                      onClick={() => setSolutionsOpen(false)}
                      className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-muted"
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-foreground">
                          {item.title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
              <div className="mt-1.5 border-t pt-1.5">
                <Link
                  to={localizePath("/solutions", region)}
                  onClick={() => setSolutionsOpen(false)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-muted"
                >
                  View all solutions <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </PopoverContent>
          </Popover>

          <Link
            to={localizePath("/demo", region)}
            className={cn(
              "transition-colors hover:text-foreground",
              basePath === "/demo" ? "font-semibold text-foreground" : "text-muted-foreground",
            )}
          >
            Live Demo
          </Link>

          <Link
            to={localizePath("/pricing", region)}
            className={cn(
              "transition-colors hover:text-foreground",
              basePath === "/pricing" ? "font-semibold text-foreground" : "text-muted-foreground",
            )}
          >
            Pricing
          </Link>

          <Link
            to={localizePath("/faq", region)}
            className={cn(
              "transition-colors hover:text-foreground",
              basePath === "/faq" ? "font-semibold text-foreground" : "text-muted-foreground",
            )}
          >
            FAQs
          </Link>

          <Link
            to={localizePath("/contact", region)}
            className={cn(
              "transition-colors hover:text-foreground",
              basePath === "/contact" ? "font-semibold text-foreground" : "text-muted-foreground",
            )}
          >
            Contact Us
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={`Change country (${region.name})`}
                className="inline-flex size-9 items-center justify-center rounded-full border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                <Globe className="size-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={8} className="w-[260px] rounded-2xl p-2">
              <p className="px-3 pt-2 text-xs font-bold text-foreground">Choose Your Country</p>
              <p className="px-3 pb-2 text-[11px] text-muted-foreground">
                View local pricing and currency.
              </p>
              <div className="space-y-0.5">
                {REGIONS.map((target) => {
                  const active = target.code === region.code;
                  return (
                    <Link
                      key={target.code}
                      to={localizePath(basePath === "/faq" ? "/faq" : basePath === "/pricing" || basePath === "/contact" || basePath === "/book" || basePath === "/demo" || basePath === "/about" || isSolutionsActive ? basePath : "/", target)}
                      hrefLang={target.hreflang}
                      onClick={() => {
                        try {
                          window.localStorage.setItem("3onshift-region", target.code);
                        } catch {
                          // ignore storage errors
                        }
                      }}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors hover:bg-muted",
                        active ? "bg-primary/10 font-semibold text-primary" : "text-foreground",
                      )}
                    >
                      <span>{target.name}</span>
                      <span className="font-mono text-[11px] opacity-75">{target.currency}</span>
                    </Link>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>

          {userQuery.isPending ? (
            <div className="h-9 w-28" aria-hidden="true" />
          ) : userQuery.data ? (
            <Button asChild size="sm" className="rounded-full px-4">
              <Link to="/dashboard">
                Dashboard <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="hidden rounded-full sm:inline-flex"
              >
                <Link to="/auth" search={{ mode: "sign-in" }}>
                  Sign In
                </Link>
              </Button>
              <Button asChild size="sm" className="hidden rounded-full px-4 sm:inline-flex">
                <Link to={localizePath("/book", region)}>
                  Book a Free Demo <ArrowRight />
                </Link>
              </Button>
            </>
          )}

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="rounded-xl lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] overflow-y-auto sm:w-[340px]">
              <SheetHeader>
                <SheetTitle className="text-left">
                  <Brand to={localizePath("/", region)} />
                </SheetTitle>
              </SheetHeader>

              <nav className="mt-6 flex flex-col gap-1" aria-label="Mobile navigation">
                <Link
                  to={localizePath("/", region)}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-medium",
                    basePath === "/" ? "bg-muted font-semibold text-foreground" : "text-foreground",
                  )}
                >
                  Home
                </Link>

                <Link
                  to={localizePath("/", region)}
                  hash="how-it-works"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-sm font-medium text-foreground"
                >
                  How It Works
                </Link>

                <button
                  type="button"
                  onClick={() => setMobileSolutionsOpen((v) => !v)}
                  className="flex items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium text-foreground hover:bg-muted"
                >
                  <span>Solutions</span>
                  <ChevronDown
                    className={cn(
                      "size-4 transition-transform",
                      mobileSolutionsOpen && "rotate-180",
                    )}
                  />
                </button>

                {mobileSolutionsOpen && (
                  <div className="ml-3 flex flex-col gap-1 border-l pl-3">
                    <Link
                      to={localizePath("/solutions", region)}
                      onClick={() => setMobileOpen(false)}
                      className="rounded-lg px-2.5 py-2 text-xs font-semibold text-primary hover:bg-muted"
                    >
                      All solutions overview
                    </Link>
                    {SOLUTIONS.map((item) => (
                      <Link
                        key={item.slug}
                        to={localizePath(item.to, region)}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "rounded-lg px-2.5 py-2 text-xs font-medium hover:bg-muted",
                          basePath === item.to
                            ? "bg-muted font-semibold text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {item.title}
                      </Link>
                    ))}
                  </div>
                )}

                <Link
                  to={localizePath("/pricing", region)}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-medium",
                    basePath === "/pricing"
                      ? "bg-muted font-semibold text-foreground"
                      : "text-foreground",
                  )}
                >
                  Pricing
                </Link>

                <Link
                  to={localizePath("/demo", region)}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-medium",
                    basePath === "/demo" ? "bg-muted font-semibold text-foreground" : "text-foreground",
                  )}
                >
                  Live Demo
                </Link>

                <Link
                  to={localizePath("/faq", region)}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-medium",
                    basePath === "/faq" ? "bg-muted font-semibold text-foreground" : "text-foreground",
                  )}
                >
                  FAQs
                </Link>

                <Link
                  to={localizePath("/contact", region)}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-medium",
                    basePath === "/contact"
                      ? "bg-muted font-semibold text-foreground"
                      : "text-foreground",
                  )}
                >
                  Contact Us
                </Link>
              </nav>

              <div className="mt-6 flex flex-col gap-2 border-t pt-5">
                {userQuery.data ? (
                  <Button asChild className="rounded-full" onClick={() => setMobileOpen(false)}>
                    <Link to="/dashboard">
                      Open dashboard <ArrowRight />
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button asChild className="rounded-full" onClick={() => setMobileOpen(false)}>
                      <Link to={localizePath("/book", region)}>
                        Book a Free Demo <ArrowRight />
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="rounded-full"
                      onClick={() => setMobileOpen(false)}
                    >
                      <Link to="/auth" search={{ mode: "sign-in" }}>
                        Sign in
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter({ region: propRegion }: { region?: RegionConfig | undefined }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const region = propRegion ?? getRegionFromPathname(pathname);
  const basePath = stripCountryPrefix(pathname);
  const isSolutionsActive = basePath === "/solutions" || basePath.startsWith("/solutions/");
  const switchTargetPath =
    basePath === "/" ||
    basePath === "/about" ||
    basePath === "/pricing" ||
    basePath === "/contact" ||
    basePath === "/book" ||
    basePath === "/demo" ||
    basePath === "/faq" ||
    isSolutionsActive
      ? basePath
      : "/";

  return (
    <footer className="bg-[#102D19] text-white">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_0.9fr_0.9fr_0.85fr]">
          {/* Column 1: Brand */}
          <div className="space-y-4">
            <Brand inverse to={localizePath("/", region)} />
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F35C02]">
              One AI. Three Tasks. Always on Shift.
            </p>
            <p className="max-w-sm text-sm leading-6 text-white/75">
              Helping restaurants worldwide automate phone orders, website orders and table
              bookings while growing their direct sales and reducing everyday workload.
            </p>
            <p className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
              <Globe className="size-3.5 text-[#F35C02]" /> Built in Australia. Serving Restaurants
              Worldwide.
            </p>
          </div>

          {/* Column 2: Solutions */}
          <div>
            <p className="text-sm font-semibold text-white">Solutions</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  to={localizePath("/solutions/ai-phone-receptionist", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  AI Phone Ordering
                </Link>
              </li>
              <li>
                <Link
                  to={localizePath("/solutions/website-widget", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  AI Website Ordering
                </Link>
              </li>
              <li>
                <Link
                  to={localizePath("/solutions/table-reservations", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  AI Table Booking
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Company */}
          <div>
            <p className="text-sm font-semibold text-white">Company</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  to={localizePath("/about", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  About Us
                </Link>
              </li>
              <li>
                <Link
                  to={localizePath("/contact", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  Contact Us
                </Link>
              </li>
              <li>
                <Link
                  to={localizePath("/pricing", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  Pricing
                </Link>
              </li>
              <li>
                <Link
                  to={localizePath("/demo", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  Live Demo
                </Link>
              </li>
              <li>
                <Link
                  to={localizePath("/book", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  Book a Free Demo
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Resources */}
          <div>
            <p className="text-sm font-semibold text-white">Resources</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  to={localizePath("/", region)}
                  hash="how-it-works"
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link
                  to={localizePath("/faq", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  FAQs
                </Link>
              </li>
              <li>
                <Link
                  to={localizePath("/", region)}
                  hash="complete-platform"
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  Explore Features
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 5: Account */}
          <div>
            <p className="text-sm font-semibold text-white">Account</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  to="/auth"
                  search={{ mode: "sign-in" }}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  Sign In
                </Link>
              </li>
              <li>
                <Link
                  to={localizePath("/book", region)}
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  Book a Free Demo
                </Link>
              </li>
              <li>
                <Link
                  to="/dashboard"
                  className="text-white/70 transition-colors hover:text-[#F35C02]"
                >
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal & Country Selector Bar */}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-white/15 pb-20 pt-6 text-xs text-white/70 lg:flex-row lg:items-center md:pb-0">
          <p>© 2026 3onShift. All rights reserved.</p>

          <nav
            aria-label="Legal"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-white/70"
          >
            <Link to="/privacy-policy" className="transition-colors hover:text-[#F35C02]">
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="opacity-40">·</span>
            <Link to="/terms-of-service" className="transition-colors hover:text-[#F35C02]">
              Terms of Service
            </Link>
            <span aria-hidden="true" className="opacity-40">·</span>
            <Link to="/refund-policy" className="transition-colors hover:text-[#F35C02]">
              Refund Policy
            </Link>
            <span aria-hidden="true" className="opacity-40">·</span>
            <Link to="/cookie-policy" className="transition-colors hover:text-[#F35C02]">
              Cookie Policy
            </Link>
          </nav>

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 px-4 py-2 text-xs font-medium text-white transition-colors hover:border-[#F35C02] hover:bg-white/10"
              >
                <Globe className="size-3.5 text-[#F35C02]" />
                <span>
                  {region.name} ({region.currency})
                </span>
                <ChevronDown className="size-3.5 opacity-80" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" side="top" sideOffset={8} className="w-[270px] rounded-2xl p-2">
              <p className="px-3 pt-2 text-xs font-bold text-foreground">Choose Your Country</p>
              <p className="px-3 pb-2 text-[11px] text-muted-foreground">
                Select your location to view local pricing and available services.
              </p>
              <div className="space-y-0.5">
                {REGIONS.map((target) => {
                  const active = target.code === region.code;
                  return (
                    <Link
                      key={target.code}
                      to={localizePath(switchTargetPath, target)}
                      hrefLang={target.hreflang}
                      onClick={() => {
                        try {
                          window.localStorage.setItem("3onshift-region", target.code);
                        } catch {
                          // ignore storage errors
                        }
                      }}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors hover:bg-muted",
                        active ? "bg-primary/10 font-semibold text-primary" : "text-foreground",
                      )}
                    >
                      <span>{target.name}</span>
                      <span className="font-mono text-[11px] opacity-75">{target.currency}</span>
                    </Link>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout({
  children,
  region: propRegion,
}: {
  children: ReactNode;
  region?: RegionConfig | undefined;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const region = useResolvedRegion(propRegion ?? getRegionFromPathname(pathname));
  const basePath = stripCountryPrefix(pathname);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-background text-foreground">
      <RegionSuggestionBar region={region} basePath={basePath} />
      <PublicHeader region={region} />
      <main className="flex-1">{children}</main>
      {region.code !== "au" && (
        <aside
          aria-label={`Availability in ${region.name}`}
          className="border-t bg-muted/50 px-5 py-3 text-center text-xs leading-5 text-muted-foreground"
        >
          3onShift is built in Melbourne, Australia. Availability, local phone numbers and pricing in{" "}
          {region.name} are confirmed before you start.{" "}
          <Link
            to={localizePath("/contact", region)}
            className="font-semibold text-primary underline underline-offset-2"
          >
            Enquire about {region.name}
          </Link>
        </aside>
      )}
      <PublicFooter region={region} />
    </div>
  );
}
