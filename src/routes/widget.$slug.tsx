import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { deriveGhlResourcesUrl, type PublicGhlWebWidget } from "@/lib/ghl-widget";
import { MARKETING_DEMO_SLUG, MARKETING_DEMO_WIDGET, parseDemoFlag } from "@/lib/marketing-demo";
import { normaliseHexColor } from "@/lib/widget-theme";

export const Route = createFileRoute("/widget/$slug")({
  validateSearch: (search: Record<string, unknown>) => ({
    mode: search["mode"] === "talk" ? ("talk" as const) : ("chat" as const),
    color: normaliseHexColor(typeof search["color"] === "string" ? search["color"] : undefined),
    demo: parseDemoFlag(search["demo"]),
  }),
  head: () => ({
    meta: [
      { title: "Restaurant assistant | 3onShift" },
      {
        name: "description",
        content:
          "Contact your restaurant assistant about orders, table bookings and menu questions.",
      },
      { property: "og:title", content: "Restaurant assistant | 3onShift" },
      {
        property: "og:description",
        content:
          "Contact your restaurant assistant about orders, table bookings and menu questions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PublicWidgetPage,
});

type WidgetInfo = {
  name: string;
  slug: string;
  aiPaused: boolean;
  receptionistName: string;
  widgetAllowed?: boolean;
  ghlWebWidget?: PublicGhlWebWidget | null;
};

function PublicWidgetPage() {
  const { slug } = Route.useParams();
  const { demo: demoFlag } = Route.useSearch();
  const [info, setInfo] = useState<WidgetInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/public/widget/info?slug=${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const isJson = res.headers.get("content-type")?.includes("application/json");
        const json = isJson
          ? ((await res.json()) as WidgetInfo & { error?: string })
          : ({ error: "Assistant is temporarily unavailable." } as WidgetInfo & {
              error?: string;
            });
        if (!res.ok) throw new Error(json.error || "Widget unavailable");
        if (!cancelled) setInfo(json);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load assistant");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loadError) {
    return (
      <main className="flex h-screen items-center justify-center bg-background p-6 text-center">
        <p className="text-sm text-muted-foreground">{loadError}</p>
      </main>
    );
  }

  if (!info) {
    return (
      <main className="flex h-screen items-center justify-center bg-background">
        <LoaderCircle className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  const ghlWidget =
    demoFlag && slug === MARKETING_DEMO_SLUG
      ? MARKETING_DEMO_WIDGET
      : info.ghlWebWidget?.widgetId
        ? info.ghlWebWidget
        : null;

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-slate-50 text-foreground">
      {info.widgetAllowed === false && !(demoFlag && slug === MARKETING_DEMO_SLUG) ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Website chat and voice calls are not included in this restaurant&apos;s current plan.
        </div>
      ) : info.aiPaused ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Our assistant is currently offline. Please try again later or call the restaurant
          directly.
        </div>
      ) : ghlWidget ? (
        <WidgetGhlHosted ghlWidget={ghlWidget} autoOpen={demoFlag} />
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Our website chat and voice assistant is being activated. Please call the restaurant
          directly or check back soon.
        </div>
      )}
    </main>
  );
}

function WebsiteSkeletonBackdrop({
  loaded,
  scriptError,
}: {
  loaded: boolean;
  scriptError: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none flex min-h-screen flex-1 flex-col select-none"
    >
      {/* Top website navigation skeleton */}
      <div className="border-b border-slate-200/80 bg-white/95 px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="size-8 rounded-lg bg-slate-200" />
            <div className="h-4 w-28 rounded-full bg-slate-200" />
          </div>
          <div className="hidden items-center gap-6 sm:flex">
            <div className="h-3 w-14 rounded-full bg-slate-200/80" />
            <div className="h-3 w-16 rounded-full bg-slate-200/80" />
            <div className="h-3 w-12 rounded-full bg-slate-200/80" />
            <div className="h-3 w-16 rounded-full bg-slate-200/80" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-20 rounded-full bg-slate-200/80" />
            <div className="h-8 w-24 rounded-full bg-slate-300/80" />
          </div>
        </div>
      </div>

      {/* Main wireframe content */}
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-8">
        {/* Hero section skeleton */}
        <div className="grid items-center gap-8 rounded-2xl border border-slate-200/80 bg-white p-6 sm:grid-cols-2 sm:p-8">
          <div className="space-y-4">
            <div className="h-5 w-32 rounded-full bg-slate-200/80" />
            <div className="space-y-2.5">
              <div className="h-7 w-11/12 rounded-lg bg-slate-200" />
              <div className="h-7 w-3/4 rounded-lg bg-slate-200" />
            </div>
            <div className="space-y-2 pt-1">
              <div className="h-3.5 w-full rounded-full bg-slate-100" />
              <div className="h-3.5 w-5/6 rounded-full bg-slate-100" />
              <div className="h-3.5 w-2/3 rounded-full bg-slate-100" />
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <div className="h-10 w-32 rounded-xl bg-slate-300/85" />
              <div className="h-10 w-28 rounded-xl border border-slate-200 bg-slate-100" />
            </div>
          </div>

          <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-slate-200/70 bg-slate-100/90 p-6">
            <div className="flex w-full max-w-[200px] flex-col items-center gap-3">
              <div className="size-12 rounded-full bg-slate-200/90" />
              <div className="h-3 w-32 rounded-full bg-slate-200" />
              <div className="h-2.5 w-24 rounded-full bg-slate-200/70" />
            </div>
          </div>
        </div>

        {/* 3-card menu / sections skeleton */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-5 w-40 rounded-lg bg-slate-200" />
            <div className="h-3.5 w-20 rounded-full bg-slate-200/80" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((cardIdx) => (
              <div
                key={cardIdx}
                className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4"
              >
                <div className="h-28 w-full rounded-xl bg-slate-100" />
                <div className="h-4 w-2/3 rounded-md bg-slate-200" />
                <div className="space-y-1.5">
                  <div className="h-3 w-full rounded-full bg-slate-100" />
                  <div className="h-3 w-4/5 rounded-full bg-slate-100" />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div className="h-4 w-14 rounded-md bg-slate-200/90" />
                  <div className="h-7 w-20 rounded-lg bg-slate-200/80" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom info strip skeleton */}
        <div className="mt-auto grid gap-4 rounded-2xl border border-slate-200/80 bg-white/80 p-5 sm:grid-cols-3">
          {[0, 1, 2].map((col) => (
            <div key={col} className="space-y-2">
              <div className="h-3.5 w-24 rounded-full bg-slate-200" />
              <div className="h-2.5 w-36 rounded-full bg-slate-100" />
              <div className="h-2.5 w-28 rounded-full bg-slate-100" />
            </div>
          ))}
        </div>
      </div>

      {!loaded && !scriptError && (
        <div className="fixed bottom-5 right-5 flex size-13 animate-pulse items-center justify-center rounded-full bg-slate-300/80 shadow-sm" />
      )}
      {scriptError && (
        <div className="fixed bottom-5 left-5 rounded-xl border bg-white px-3 py-2 text-xs text-destructive shadow-sm">
          Could not load the chat &amp; voice widget.
        </div>
      )}
    </div>
  );
}

function WidgetGhlHosted({
  ghlWidget,
  autoOpen = false,
}: {
  ghlWidget: PublicGhlWebWidget & { resourcesUrl?: string };
  autoOpen?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [scriptError, setScriptError] = useState(false);

  useEffect(() => {
    setScriptError(false);
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-widget-id="${ghlWidget.widgetId}"]`,
    );
    if (existing) {
      setLoaded(true);
      return;
    }
    const script = document.createElement("script");
    script.src = ghlWidget.scriptUrl;
    script.async = true;
    script.setAttribute(
      "data-resources-url",
      ghlWidget.resourcesUrl ?? deriveGhlResourcesUrl(ghlWidget.scriptUrl),
    );
    script.setAttribute("data-widget-id", ghlWidget.widgetId);
    script.onload = () => setLoaded(true);
    script.onerror = () => setScriptError(true);
    document.body.appendChild(script);
    return () => {
      script.remove();
      document.querySelectorAll("chat-widget").forEach((el) => el.remove());
    };
  }, [ghlWidget.scriptUrl, ghlWidget.resourcesUrl, ghlWidget.widgetId]);

  useEffect(() => {
    if (!autoOpen || !loaded) return;
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      const lc = (
        window as unknown as {
          leadConnector?: { chatWidget?: { openWidget?: () => void } };
        }
      ).leadConnector;
      if (lc?.chatWidget?.openWidget) {
        lc.chatWidget.openWidget();
        window.clearInterval(timer);
        return;
      }
      const launcher = document
        .querySelector("chat-widget")
        ?.shadowRoot?.querySelector<HTMLElement>("button");
      if (launcher) {
        launcher.click();
        window.clearInterval(timer);
        return;
      }
      if (attempts >= 12) {
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [autoOpen, loaded]);

  return <WebsiteSkeletonBackdrop loaded={loaded} scriptError={scriptError} />;
}
