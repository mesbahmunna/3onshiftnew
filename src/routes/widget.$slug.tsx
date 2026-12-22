import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LoaderCircle, MessageSquare, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deriveGhlResourcesUrl, type PublicGhlWebWidget } from "@/lib/ghl-widget";
import {
  MARKETING_DEMO_SLUG,
  MARKETING_DEMO_WIDGET,
  marketingDemoDisplay,
  parseDemoFlag,
} from "@/lib/marketing-demo";
import { WIDGET_BRAND_NAME, contrastTextColor, normaliseHexColor } from "@/lib/widget-theme";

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
  const { color, demo: demoFlag } = Route.useSearch();
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => {
    setEmbedded(window.parent !== window);
  }, []);
  const demoDisplay = marketingDemoDisplay({ slug, demoFlag, embedded });
  const [info, setInfo] = useState<WidgetInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const accentText = contrastTextColor(color);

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

  function closePanel() {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "dineline:close" }, "*");
    }
  }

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
    <main className="flex h-screen flex-col bg-background text-foreground">
      <header
        className="flex items-center justify-between gap-2 px-4 py-3"
        style={{ backgroundColor: color, color: accentText }}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{demoDisplay?.name ?? info.name}</p>
          <p className="truncate text-[11px] opacity-80">
            {demoDisplay?.receptionistName ?? info.receptionistName} ·{" "}
            {info.aiPaused ? "Currently paused" : "Online now"}
          </p>
        </div>
        {typeof window !== "undefined" && window.parent !== window && (
          <button
            type="button"
            onClick={closePanel}
            aria-label="Close"
            className="rounded-full p-1 opacity-80 hover:bg-black/15 hover:opacity-100"
          >
            <X className="size-4" />
          </button>
        )}
      </header>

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
        <WidgetGhlHosted
          info={info}
          ghlWidget={ghlWidget}
          accentColor={color}
          accentText={accentText}
          autoOpen={demoFlag}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Our website chat and voice assistant is being activated. Please call the restaurant
          directly or check back soon.
        </div>
      )}

      <footer className="border-t bg-card py-1.5 text-center text-[11px] text-muted-foreground">
        Powered by <span className="font-semibold text-foreground">{WIDGET_BRAND_NAME}</span>
      </footer>
    </main>
  );
}

function WidgetGhlHosted({
  info,
  ghlWidget,
  accentColor,
  accentText,
  autoOpen = false,
}: {
  info: WidgetInfo;
  ghlWidget: PublicGhlWebWidget & { resourcesUrl?: string };
  accentColor: string;
  accentText: string;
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

  function openGhlWidget() {
    const lc = (
      window as unknown as {
        leadConnector?: { chatWidget?: { openWidget?: () => void } };
      }
    ).leadConnector;
    if (lc?.chatWidget?.openWidget) {
      lc.chatWidget.openWidget();
      return;
    }
    const host = document.querySelector("chat-widget");
    const launcher = host?.shadowRoot?.querySelector<HTMLElement>("button");
    launcher?.click();
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <div
        className="flex size-12 items-center justify-center rounded-2xl shadow-sm"
        style={{ backgroundColor: accentColor, color: accentText }}
      >
        <MessageSquare className="size-6" />
      </div>
      <div className="max-w-sm space-y-1.5">
        <h2 className="text-base font-semibold text-foreground">{info.name} AI Assistant</h2>
        <p className="text-sm text-muted-foreground">
          {scriptError
            ? "Could not load the chat & voice widget. Check the widget configuration or try again."
            : loaded
              ? "Use the chat & voice bubble in the bottom-right corner to ask about the menu, place a pickup or delivery order, or book a table."
              : "Loading live Web Chat & Voice assistant…"}
        </p>
      </div>
      <Button
        type="button"
        disabled={!loaded || scriptError}
        onClick={openGhlWidget}
        style={{ backgroundColor: accentColor, color: accentText }}
      >
        {loaded ? "Open Chat & Voice Assistant" : "Loading assistant…"}
      </Button>
    </div>
  );
}
