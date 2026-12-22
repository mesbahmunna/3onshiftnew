import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, CheckCircle2, LoaderCircle } from "lucide-react";
import {
  BookingFlowCard,
  ReservationCalendarActions,
  type ConfirmedReservation,
} from "@/components/booking-flow-card";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { marketingDemoDisplay, parseDemoFlag } from "@/lib/marketing-demo";
import { WIDGET_BRAND_NAME, contrastTextColor, normaliseHexColor } from "@/lib/widget-theme";

export const Route = createFileRoute("/reserve/$slug")({
  validateSearch: (search: Record<string, unknown>) => ({
    color: normaliseHexColor(typeof search["color"] === "string" ? search["color"] : undefined),
    demo: parseDemoFlag(search["demo"]),
  }),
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
  const accentText = contrastTextColor(color);
  const [info, setInfo] = useState<ReserveInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmedReservation | null>(null);
  const [bookingKey, setBookingKey] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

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

  const locationText = [info.suburb, info.state].filter(Boolean).join(", ");
  const unavailable = !info.reservationsEnabled;
  const displayName = demoDisplay?.name ?? info.name;

  return (
    <main ref={containerRef} className="flex flex-col bg-background text-foreground">
      <header className="px-4 py-3.5" style={{ backgroundColor: color, color: accentText }}>
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-black/15">
            <CalendarDays className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Reserve a table · {displayName}</p>
            <p className="truncate text-[11px] opacity-80">
              {locationText || "Online table booking"} · Up to {info.maxPartySize} guests
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
        {unavailable ? (
          <div className="rounded-2xl border bg-muted/40 p-5 text-center text-sm text-muted-foreground">
            Online table reservations are currently paused. Please contact {displayName} directly.
          </div>
        ) : confirmed ? (
          <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-primary/30 bg-primary/5 p-5 text-sm">
            <div className="flex items-center gap-2 font-semibold text-primary">
              <CheckCircle2 className="size-5 shrink-0" />
              {confirmed.status === "pending"
                ? "Awaiting restaurant approval"
                : "Booking confirmed"}{" "}
              · {confirmed.reservation_number}
            </div>
            <dl className="space-y-1.5 text-xs text-muted-foreground">
              <div>
                <span className="font-medium text-foreground">When:</span>{" "}
                {formatDateTime(confirmed.reservation_start, info.timezone)}
              </div>
              <div>
                <span className="font-medium text-foreground">Guests:</span> {confirmed.party_size}
              </div>
              <div>
                <span className="font-medium text-foreground">Name:</span> {confirmed.customer_name}
              </div>
            </dl>
            <ReservationCalendarActions restaurantName={displayName} reservation={confirmed} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full rounded-xl"
              onClick={() => {
                setConfirmed(null);
                setBookingKey((k) => k + 1);
              }}
            >
              Book another table
            </Button>
          </div>
        ) : (
          <BookingFlowCard
            key={bookingKey}
            info={info}
            accentColor={color}
            accentText={accentText}
            onConfirmed={setConfirmed}
          />
        )}
      </div>

      <footer className="border-t bg-card py-1.5 text-center text-[11px] text-muted-foreground">
        Powered by <span className="font-semibold text-foreground">{WIDGET_BRAND_NAME}</span>
      </footer>
    </main>
  );
}
