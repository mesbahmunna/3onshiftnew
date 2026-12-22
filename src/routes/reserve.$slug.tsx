import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarCheck2, CalendarDays, LoaderCircle, User, Users } from "lucide-react";
import {
  BookingFlowCard,
  BookingStepIndicator,
  ReservationCalendarActions,
  type ConfirmedReservation,
} from "@/components/booking-flow-card";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { marketingDemoDisplay, parseDemoFlag } from "@/lib/marketing-demo";
import { WIDGET_BRAND_NAME, contrastTextColor, normaliseHexColor } from "@/lib/widget-theme";

export const Route = createFileRoute("/reserve/$slug")({
  validateSearch: (search: Record<string, unknown>) => {
    const rawColor = typeof search["color"] === "string" ? search["color"].trim() : "";
    return {
      color: /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor.toLowerCase() : undefined,
      demo: parseDemoFlag(search["demo"]),
    };
  },
  head: () => ({
    meta: [
      { title: "Reserve a table | 3onShift" },
      {
        name: "description",
        content: "Choose a date, available time and party size for your restaurant table booking.",
      },
      { property: "og:title", content: "Reserve a table | 3onShift" },
      {
        property: "og:description",
        content: "Choose a date, available time and party size for your restaurant table booking.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PublicReservationPage,
});

type ReserveInfo = {
  name: string;
  slug: string;
  aiPaused: boolean;
  suburb: string;
  state: string;
  timezone: string;
  reservationsEnabled: boolean;
  maxPartySize: number;
  advanceDays: number;
  closedDays: number[];
  bookingColor?: string | undefined;
};

function PublicReservationPage() {
  const { slug } = Route.useParams();
  const { color, demo: demoFlag } = Route.useSearch();
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => {
    setEmbedded(window.parent !== window);
  }, []);
  // Display-only label for the marketing demo embed; real booking pages are never relabelled.
  const demoDisplay = marketingDemoDisplay({ slug, demoFlag, embedded });
  const [info, setInfo] = useState<ReserveInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmedReservation | null>(null);
  const [bookingKey, setBookingKey] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const effectiveColor = color ?? normaliseHexColor(info?.bookingColor, "#0d1424");
  const accentText = contrastTextColor(effectiveColor);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/public/widget/info?slug=${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const isJson = res.headers.get("content-type")?.includes("application/json");
        const json = isJson
          ? ((await res.json()) as ReserveInfo & { error?: string })
          : ({ error: "Booking system is temporarily unavailable." } as ReserveInfo & {
              error?: string;
            });
        if (!res.ok) throw new Error(json.error || "Reservation widget unavailable");
        if (!cancelled) setInfo(json);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load reservations");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (typeof window === "undefined" || window.parent === window) return;
    const node = containerRef.current;
    if (!node) return;

    const notifyHeight = () => {
      const height = Math.ceil(node.getBoundingClientRect().height);
      if (height > 0) {
        window.parent.postMessage({ type: "dineline:reserve-resize", height }, "*");
      }
    };

    notifyHeight();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(notifyHeight);
      observer.observe(node);
      return () => observer.disconnect();
    }
    return undefined;
  }, [info, loadError, confirmed, bookingKey]);

  if (loadError) {
    return (
      <main
        ref={containerRef}
        className="flex min-h-[220px] items-center justify-center bg-background p-6 text-center"
      >
        <p className="text-sm text-muted-foreground">{loadError}</p>
      </main>
    );
  }

  if (!info) {
    return (
      <main
        ref={containerRef}
        className="flex min-h-[340px] items-center justify-center bg-background"
      >
        <LoaderCircle className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  const unavailable = !info.reservationsEnabled;
  const displayName = demoDisplay?.name ?? info.name;

  return (
    <main ref={containerRef} className="flex flex-col bg-background text-foreground">
      <div className="mx-auto w-full max-w-[452px] p-4">
        {unavailable ? (
          <div className="flex min-h-[420px] items-center justify-center rounded-2xl border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
            Online table reservations are currently paused. Please contact {displayName} directly.
          </div>
        ) : confirmed ? (
          <div className="w-full">
            <BookingStepIndicator
              step={3}
              accentColor={effectiveColor}
              accentText={accentText}
              thirdLabel={confirmed.status === "pending" ? "Submitted" : "Confirmed"}
            />
            <div className="mx-auto flex min-h-[420px] w-full max-w-[420px] items-center justify-center rounded-2xl border bg-card p-5 text-center shadow-sm">
              <div className="w-full max-w-sm">
                <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600">
                  <CalendarCheck2 className="size-7" />
                </span>

                <h2 className="mt-4 font-sans text-xl font-bold tracking-tight text-foreground">
                  {confirmed.status === "pending"
                    ? "Awaiting Restaurant Approval"
                    : "Booking Confirmed"}
                </h2>
                <p className="mt-1.5 inline-flex rounded-full bg-muted px-3 py-0.5 text-xs font-semibold tracking-wide text-foreground">
                  {confirmed.reservation_number}
                </p>

                <dl className="mt-5 divide-y rounded-xl border bg-muted/25 text-left text-sm">
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <CalendarDays className="size-3.5" /> When
                    </dt>
                    <dd className="text-xs font-semibold text-foreground">
                      {formatDateTime(confirmed.reservation_start, info.timezone)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <Users className="size-3.5" /> Guests
                    </dt>
                    <dd className="text-xs font-semibold text-foreground">
                      {confirmed.party_size} {confirmed.party_size === 1 ? "Guest" : "Guests"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <User className="size-3.5" /> Name
                    </dt>
                    <dd className="text-xs font-semibold text-foreground">
                      {confirmed.customer_name}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 space-y-3">
                  <ReservationCalendarActions
                    restaurantName={displayName}
                    reservation={confirmed}
                  />
                  <Button
                    type="button"
                    className="h-10 w-full rounded-xl text-xs font-semibold hover:opacity-90"
                    style={{ backgroundColor: effectiveColor, color: accentText }}
                    onClick={() => {
                      setConfirmed(null);
                      setBookingKey((k) => k + 1);
                    }}
                  >
                    Book another table
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <BookingFlowCard
            key={bookingKey}
            info={info}
            accentColor={effectiveColor}
            accentText={accentText}
            onConfirmed={setConfirmed}
          />
        )}
      </div>

      <footer className="border-t py-1.5 text-center text-[11px] text-muted-foreground">
        Powered by <span className="font-semibold text-foreground">{WIDGET_BRAND_NAME}</span>
      </footer>
    </main>
  );
}
