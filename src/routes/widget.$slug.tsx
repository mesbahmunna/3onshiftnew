import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  LoaderCircle,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from "lucide-react";
import {
  BookingFlowCard,
  ReservationCalendarActions,
  type ConfirmedReservation,
} from "@/components/booking-flow-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { formatAud, formatDateTime } from "@/lib/format";
import { deriveGhlResourcesUrl, type PublicGhlWebWidget } from "@/lib/ghl-widget";
import { cn } from "@/lib/utils";
import type { WidgetOrderDraft } from "@/lib/widget.server";
import { marketingDemoDisplay, parseDemoFlag } from "@/lib/marketing-demo";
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
  greeting: string;
  cuisineType: string;
  suburb: string;
  state: string;
  timezone: string;
  languageLabel: string;
  widgetAllowed?: boolean;
  ghlWebWidget?: PublicGhlWebWidget | null;
  reservationsEnabled: boolean;
  maxPartySize: number;
  advanceDays: number;
  closedDays: number[];
};

type ConfirmedOrder = {
  id: string;
  order_number: string;
  order_type: "pickup" | "delivery";
  requested_at: string;
  total_cents: number;
  customer_name: string;
  status: string;
};

type ChatMessage = {
  role: "user" | "assistant";
  /** What is sent to the assistant. */
  content: string;
  /** Marketing demo only: shown instead of `content`, never sent. */
  display?: string;
  bookingConfirmed?: ConfirmedReservation;
  orderConfirmed?: ConfirmedOrder;
};

type Caption = { speaker: "You" | "Assistant"; text: string };

function PublicWidgetPage() {
  const { slug } = Route.useParams();
  const { mode: initialMode, color, demo: demoFlag } = Route.useSearch();
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => {
    setEmbedded(window.parent !== window);
  }, []);
  // Display-only labels for the marketing demo embed; real widgets are never relabelled.
  const demoDisplay = marketingDemoDisplay({ slug, demoFlag, embedded });
  const [mode, setMode] = useState<"chat" | "talk">(initialMode);
  const [info, setInfo] = useState<WidgetInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const accentText = contrastTextColor(color);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/public/widget/info?slug=${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const isJson = res.headers.get("content-type")?.includes("application/json");
        const json = isJson
          ? ((await res.json()) as WidgetInfo & { error?: string })
          : ({ error: "Assistant is temporarily unavailable." } as WidgetInfo & { error?: string });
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

  const hasGhlWebWidget =
    !demoFlag && Boolean(info.ghlWebWidget?.mode === "ghl" && info.ghlWebWidget.widgetId);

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
        <div className="flex items-center gap-1">
          {demoFlag ? (
            <div className="flex rounded-full bg-black/15 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode("chat")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors",
                  mode === "chat"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "opacity-85 hover:opacity-100",
                )}
              >
                <MessageSquare className="size-3" /> Chat
              </button>
              <button
                type="button"
                onClick={() => setMode("talk")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors",
                  mode === "talk"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "opacity-85 hover:opacity-100",
                )}
              >
                <Phone className="size-3" /> Talk
              </button>
            </div>
          ) : null}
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
        </div>
      </header>

      {info.widgetAllowed === false ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Website chat and voice calls are not included in this restaurant&apos;s current plan.
        </div>
      ) : info.aiPaused ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Our assistant is currently offline. Please try again later or call the restaurant
          directly.
        </div>
      ) : hasGhlWebWidget && info.ghlWebWidget ? (
        <WidgetGhlHosted
          info={info}
          ghlWidget={info.ghlWebWidget}
          accentColor={color}
          accentText={accentText}
        />
      ) : demoFlag ? (
        mode === "chat" ? (
          <WidgetChat
            key={demoDisplay ? "demo" : "live"}
            info={info}
            accentColor={color}
            accentText={accentText}
            displayName={demoDisplay?.name}
            displayGreeting={demoDisplay?.greeting}
          />
        ) : (
          <WidgetTalk
            info={info}
            accentColor={color}
            accentText={accentText}
            displayReceptionistName={demoDisplay?.receptionistName}
          />
        )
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
}: {
  info: WidgetInfo;
  ghlWidget: PublicGhlWebWidget;
  accentColor: string;
  accentText: string;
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
    script.setAttribute("data-resources-url", deriveGhlResourcesUrl(ghlWidget.scriptUrl));
    script.setAttribute("data-widget-id", ghlWidget.widgetId);
    script.onload = () => setLoaded(true);
    script.onerror = () => setScriptError(true);
    document.body.appendChild(script);
    return () => {
      script.remove();
      document.querySelectorAll("chat-widget").forEach((el) => el.remove());
    };
  }, [ghlWidget.scriptUrl, ghlWidget.widgetId]);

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
            ? "Could not load the GoHighLevel Chat & Voice Widget. Check the widget ID or try again."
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

function WidgetChat({
  info,
  accentColor,
  accentText,
  displayName,
  displayGreeting,
}: {
  info: WidgetInfo;
  accentColor: string;
  accentText: string;
  displayName?: string | undefined;
  displayGreeting?: string | undefined;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: info.greeting,
      ...(displayGreeting ? { display: displayGreeting } : {}),
    },
  ]);
  const [input, setInput] = useState("");
  const [callId, setCallId] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [orderDraft, setOrderDraft] = useState<WidgetOrderDraft | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending, bookingOpen, orderDraft]);

  async function submitText(rawText: string, clearInput = false) {
    const text = rawText.trim();
    if (!text || sending) return;

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    if (clearInput) setInput("");
    setErrorMsg(null);
    setSending(true);

    try {
      const res = await fetch("/api/public/widget/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug: info.slug,
          callId,
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const json = (await res.json()) as {
        callId?: string;
        reply?: string;
        action?: "open_booking" | "open_order";
        orderDraft?: WidgetOrderDraft;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Could not send message");
      if (json.callId) setCallId(json.callId);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: json.reply || "Sorry, I missed that." },
      ]);
      if (json.action === "open_booking" && info.reservationsEnabled) {
        setOrderDraft(null);
        setBookingOpen(true);
      } else if (json.action === "open_order" && json.orderDraft) {
        setBookingOpen(false);
        setOrderDraft(json.orderDraft);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  }

  function sendMessage(e: FormEvent) {
    e.preventDefault();
    void submitText(input, true);
  }

  function handleBookingConfirmed(reservation: ConfirmedReservation) {
    setBookingOpen(false);
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `Your table for ${reservation.party_size} ${reservation.status === "pending" ? "is awaiting restaurant approval" : "is confirmed"} under ${reservation.customer_name} for ${formatDateTime(reservation.reservation_start, info.timezone)}.`,
        bookingConfirmed: reservation,
      },
    ]);
  }

  function handleOrderConfirmed(order: ConfirmedOrder) {
    setOrderDraft(null);
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `Your ${order.order_type} order ${order.order_number} (${formatAud(order.total_cents)}) is confirmed under ${order.customer_name} for ${formatDateTime(order.requested_at, info.timezone)}!`,
        orderConfirmed: order,
      },
    ]);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m, idx) => (
          <div key={idx} className="space-y-2">
            <div
              style={
                m.role === "user" ? { backgroundColor: accentColor, color: accentText } : undefined
              }
              className={cn(
                "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                m.role === "user" ? "ml-auto" : "bg-muted text-foreground",
              )}
            >
              {m.display ?? m.content}
            </div>
            {m.bookingConfirmed && (
              <div className="max-w-[90%] rounded-2xl border border-primary/30 bg-primary/5 p-3.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-primary">
                  <CheckCircle2 className="size-4 shrink-0" />
                  {m.bookingConfirmed.status === "pending"
                    ? "Awaiting restaurant approval"
                    : "Booking confirmed"}{" "}
                  · {m.bookingConfirmed.reservation_number}
                </div>
                <dl className="mt-2 space-y-1 text-muted-foreground">
                  <div>
                    <span className="font-medium text-foreground">When:</span>{" "}
                    {formatDateTime(m.bookingConfirmed.reservation_start, info.timezone)}
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Guests:</span>{" "}
                    {m.bookingConfirmed.party_size}
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Name:</span>{" "}
                    {m.bookingConfirmed.customer_name}
                  </div>
                </dl>
                <ReservationCalendarActions
                  restaurantName={displayName ?? info.name}
                  reservation={m.bookingConfirmed}
                />
              </div>
            )}
            {m.orderConfirmed && (
              <div className="max-w-[90%] rounded-2xl border border-primary/30 bg-primary/5 p-3.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-primary">
                  <CheckCircle2 className="size-4 shrink-0" />
                  Order confirmed · {m.orderConfirmed.order_number}
                </div>
                <dl className="mt-2 space-y-1 text-muted-foreground">
                  <div>
                    <span className="font-medium text-foreground">Type:</span>{" "}
                    <span className="capitalize">{m.orderConfirmed.order_type}</span>
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Total:</span>{" "}
                    {formatAud(m.orderConfirmed.total_cents)}
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Name:</span>{" "}
                    {m.orderConfirmed.customer_name}
                  </div>
                </dl>
              </div>
            )}
          </div>
        ))}

        {bookingOpen && info.reservationsEnabled && (
          <BookingFlowCard
            info={info}
            callId={callId}
            accentColor={accentColor}
            accentText={accentText}
            onCancel={() => setBookingOpen(false)}
            onConfirmed={handleBookingConfirmed}
          />
        )}

        {orderDraft && (
          <OrderFlowCard
            slug={info.slug}
            timezone={info.timezone}
            callId={callId}
            draft={orderDraft}
            accentColor={accentColor}
            accentText={accentText}
            onCancel={() => setOrderDraft(null)}
            onConfirmed={handleOrderConfirmed}
          />
        )}

        {sending && (
          <div className="inline-flex items-center gap-2 rounded-2xl bg-muted px-3.5 py-2 text-xs text-muted-foreground">
            <LoaderCircle className="size-3.5 animate-spin" /> Typing…
          </div>
        )}
        {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}
        <div ref={bottomRef} />
      </div>

      {!bookingOpen && !orderDraft && (
        <div className="flex flex-wrap gap-1.5 border-t bg-muted/20 px-3 py-2">
          {info.reservationsEnabled && (
            <button
              type="button"
              disabled={sending}
              onClick={() => setBookingOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              <CalendarDays className="size-3.5 text-primary" /> Book a table
            </button>
          )}
          <button
            type="button"
            disabled={sending}
            onClick={() => void submitText("I'd like to order food")}
            className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            <ShoppingBag className="size-3.5 text-primary" /> Order food
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => void submitText("What's on the menu?")}
            className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            <UtensilsCrossed className="size-3.5 text-primary" /> View menu
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => void submitText("What are your opening hours and address?")}
            className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            <Clock className="size-3.5 text-primary" /> Need info
          </button>
        </div>
      )}

      <form onSubmit={sendMessage} className="flex items-center gap-2 border-t bg-card p-3">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about menu, book a table, or order…"
          disabled={sending}
          className="h-10"
        />
        <Button
          type="submit"
          size="icon"
          disabled={sending || !input.trim()}
          aria-label="Send"
          style={{ backgroundColor: accentColor, color: accentText }}
        >
          <Send className="size-4" />
        </Button>
      </form>
    </div>
  );
}

function todayAndDefaultTimeInTz(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(Date.now() + 45 * 60_000));
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

function OrderFlowCard({
  slug,
  timezone,
  callId,
  draft,
  accentColor,
  accentText,
  onCancel,
  onConfirmed,
}: {
  slug: string;
  timezone: string;
  callId: string | undefined;
  draft: WidgetOrderDraft;
  accentColor: string;
  accentText: string;
  onCancel: () => void;
  onConfirmed: (order: ConfirmedOrder) => void;
}) {
  const defaultType: "pickup" | "delivery" = draft.pickupEnabled ? "pickup" : "delivery";
  const initialLocal = todayAndDefaultTimeInTz(timezone);
  const [orderType, setOrderType] = useState<"pickup" | "delivery">(defaultType);
  const [scheduleMode, setScheduleMode] = useState<"asap" | "scheduled">("asap");
  const [requestedDate, setRequestedDate] = useState(initialLocal.date);
  const [requestedTime, setRequestedTime] = useState(initialLocal.time);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliverySuburb, setDeliverySuburb] = useState("");
  const [deliveryPostcode, setDeliveryPostcode] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const deliveryFee = orderType === "delivery" ? draft.deliveryFeeCents : 0;
  const totalCents = draft.subtotalCents + deliveryFee;

  async function submitOrder(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setOrderError(null);
    try {
      const requestedAtLocal =
        scheduleMode === "scheduled" && requestedDate && requestedTime
          ? `${requestedDate}T${requestedTime}`
          : null;
      const res = await fetch("/api/public/widget/order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug,
          callId,
          orderType,
          customerName,
          customerPhone,
          requestedAtLocal,
          deliveryAddress: orderType === "delivery" ? deliveryAddress : undefined,
          deliverySuburb: orderType === "delivery" ? deliverySuburb : undefined,
          deliveryPostcode: orderType === "delivery" ? deliveryPostcode : undefined,
          notes: notes.trim() || undefined,
          items: draft.items.map((item) => ({
            menu_item_id: item.menu_item_id,
            quantity: item.quantity,
            option_ids: item.options.map((o) => o.id),
            notes: item.notes,
          })),
        }),
      });
      const json = (await res.json()) as { order?: ConfirmedOrder; error?: string };
      if (!res.ok || !json.order) {
        throw new Error(json.error || "Could not place order");
      }
      onConfirmed(json.order);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "Could not place order");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border bg-card p-3.5 text-sm shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2 border-b pb-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <ShoppingBag className="size-3.5 text-primary" />
          Complete your order
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Cancel
        </button>
      </div>

      <ul className="mb-3 space-y-1.5 rounded-xl bg-muted/50 p-2.5 text-xs">
        {draft.items.map((item, idx) => (
          <li key={`${item.menu_item_id}-${idx}`} className="flex justify-between gap-2">
            <span>
              <span className="font-medium">
                {item.quantity}× {item.name}
              </span>
              {item.options.length > 0 && (
                <span className="block text-[11px] text-muted-foreground">
                  {item.options.map((o) => o.name).join(", ")}
                </span>
              )}
            </span>
            <span className="shrink-0 font-semibold">{formatAud(item.line_total_cents)}</span>
          </li>
        ))}
        {orderType === "delivery" && draft.deliveryFeeCents > 0 && (
          <li className="flex justify-between border-t pt-1 text-muted-foreground">
            <span>Delivery fee</span>
            <span>{formatAud(draft.deliveryFeeCents)}</span>
          </li>
        )}
        <li className="flex justify-between border-t pt-1 font-semibold">
          <span>Total</span>
          <span>{formatAud(totalCents)}</span>
        </li>
      </ul>

      <form onSubmit={submitOrder} className="space-y-3">
        {draft.pickupEnabled && draft.deliveryEnabled && (
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["pickup", `Pickup (~${draft.pickupPrepMinutes}m)`],
                ["delivery", `Delivery (~${draft.deliveryEtaMinutes}m)`],
              ] as const
            ).map(([type, label]) => (
              <button
                key={type}
                type="button"
                onClick={() => setOrderType(type)}
                className={cn(
                  "rounded-xl border py-2 text-xs font-medium transition-colors",
                  orderType === type
                    ? "border-primary bg-primary/10 text-primary"
                    : "bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          <Label className="text-xs">
            {orderType === "pickup" ? "Pickup date & time" : "Delivery date & time"}
          </Label>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                [
                  "asap",
                  `ASAP (~${orderType === "pickup" ? draft.pickupPrepMinutes : draft.deliveryEtaMinutes}m)`,
                ],
                ["scheduled", "Choose date & time"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setScheduleMode(mode)}
                className={cn(
                  "rounded-xl border py-2 text-xs font-medium transition-colors",
                  scheduleMode === mode
                    ? "border-primary bg-primary/10 text-primary"
                    : "bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {scheduleMode === "scheduled" && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Input
                type="date"
                required
                min={initialLocal.date}
                value={requestedDate}
                onChange={(e) => setRequestedDate(e.target.value)}
                aria-label="Order date"
                className="h-9 text-xs"
              />
              <Input
                type="time"
                required
                value={requestedTime}
                onChange={(e) => setRequestedTime(e.target.value)}
                aria-label="Order time"
                className="h-9 text-xs"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="order-name" className="text-xs">
              Your name
            </Label>
            <Input
              id="order-name"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Alex Rossi"
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="order-phone" className="text-xs">
              Phone number
            </Label>
            <Input
              id="order-phone"
              required
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="0412 345 678"
              className="h-9 text-xs"
            />
          </div>
        </div>

        {orderType === "delivery" && (
          <div className="space-y-2 rounded-xl border bg-muted/20 p-2.5">
            <div className="space-y-1">
              <Label htmlFor="order-address" className="text-xs">
                Street address
              </Label>
              <Input
                id="order-address"
                required
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="123 Smith Street"
                className="h-9 bg-background text-xs"
              />
            </div>
            <div className="grid grid-cols-[1fr_90px] gap-2">
              <div className="space-y-1">
                <Label htmlFor="order-suburb" className="text-xs">
                  Suburb
                </Label>
                <Input
                  id="order-suburb"
                  value={deliverySuburb}
                  onChange={(e) => setDeliverySuburb(e.target.value)}
                  placeholder="Fitzroy"
                  className="h-9 bg-background text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="order-postcode" className="text-xs">
                  Postcode
                </Label>
                <Input
                  id="order-postcode"
                  required
                  maxLength={4}
                  pattern="\d{4}"
                  value={deliveryPostcode}
                  onChange={(e) => setDeliveryPostcode(e.target.value)}
                  placeholder="3065"
                  className="h-9 bg-background text-xs"
                />
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1">
          <Label htmlFor="order-notes" className="text-xs">
            Notes (optional)
          </Label>
          <Input
            id="order-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Allergies, cutlery, gate code…"
            className="h-9 text-xs"
          />
        </div>

        {orderError && <p className="text-xs text-destructive">{orderError}</p>}

        <Button
          type="submit"
          disabled={submitting}
          className="h-9 w-full rounded-xl text-xs font-semibold"
          style={{ backgroundColor: accentColor, color: accentText }}
        >
          {submitting && <LoaderCircle className="animate-spin" />}
          Place order · {formatAud(totalCents)}
        </Button>
      </form>
    </div>
  );
}

function WidgetTalk({
  info,
  accentColor,
  accentText,
  displayReceptionistName,
}: {
  info: WidgetInfo;
  accentColor: string;
  accentText: string;
  displayReceptionistName?: string | undefined;
}) {
  const [endpoint, setEndpoint] = useState("");
  const [starting, setStarting] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const captionRef = useRef<Caption[]>([]);

  const voice = useLiveVoice({
    ...(endpoint ? { url: endpoint } : {}),
    onEvent(event: LiveEvent) {
      if (
        event.type === "session.input_transcript.delta" ||
        event.type === "session.output_transcript.delta"
      ) {
        const speaker = event.type === "session.input_transcript.delta" ? "You" : "Assistant";
        const delta = typeof event["delta"] === "string" ? event["delta"] : "";
        if (!delta) return;
        const next = [...captionRef.current];
        const last = next[next.length - 1];
        if (last?.speaker === speaker) {
          next[next.length - 1] = { ...last, text: last.text + delta };
        } else {
          next.push({ speaker, text: delta });
        }
        captionRef.current = next;
        setCaptions(next);
      }
      if (event.type === "app.closed") {
        setStarting(false);
      }
    },
  });

  async function startWebCall() {
    setStarting(true);
    setCallError(null);
    setCaptions([]);
    captionRef.current = [];
    try {
      const res = await fetch("/api/public/widget/talk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: info.slug }),
      });
      const json = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !json.token) {
        throw new Error(json.error || "Could not start web call");
      }
      const url = `/api/live?token=${encodeURIComponent(json.token)}`;
      flushSync(() => setEndpoint(url));
      voice.start();
    } catch (err) {
      setStarting(false);
      setCallError(err instanceof Error ? err.message : "Could not start web call");
    }
  }

  const connected = voice.status === "connected";
  const connecting = starting || voice.status === "connecting";

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between p-4">
      <div className="flex flex-col items-center justify-center py-6 text-center">
        <div
          style={
            connected
              ? {
                  borderColor: accentColor,
                  backgroundColor: `${accentColor}1a`,
                  color: accentColor,
                }
              : undefined
          }
          className={cn(
            "flex size-20 items-center justify-center rounded-full border bg-muted transition-transform",
            connected && "scale-105",
          )}
        >
          <Mic className="size-8" />
        </div>
        <h2 className="mt-4 text-base font-semibold">
          {connected
            ? `Speaking with ${displayReceptionistName ?? info.receptionistName}`
            : connecting
              ? "Connecting…"
              : "Talk to our AI assistant"}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {connected
            ? "Speak naturally to ask about our menu, place an order, or book a table."
            : "Tap Start web call to speak directly using your microphone."}
        </p>
        {(callError || voice.error) && (
          <p className="mt-3 rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {callError || voice.error}
          </p>
        )}
        {voice.playbackBlocked && (
          <Button type="button" size="sm" className="mt-3" onClick={voice.resumePlayback}>
            Tap to enable audio
          </Button>
        )}
      </div>

      {captions.length > 0 && (
        <div className="mb-4 max-h-44 space-y-2 overflow-y-auto rounded-2xl border bg-muted/40 p-3 text-xs">
          {captions.map((c, idx) => (
            <p key={idx}>
              <span className="font-semibold">{c.speaker}: </span>
              <span className="text-muted-foreground">{c.text}</span>
            </p>
          ))}
        </div>
      )}

      <div className="flex items-center justify-center gap-2 border-t pt-4">
        <audio ref={voice.audioRef} autoPlay className="hidden" />
        {connected || connecting ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => voice.setMuted(!voice.muted)}
              disabled={!connected}
            >
              {voice.muted ? <MicOff /> : <Mic />}
              {voice.muted ? "Unmute" : "Mute"}
            </Button>
            <Button type="button" variant="destructive" size="sm" onClick={voice.stop}>
              <PhoneOff /> End call
            </Button>
          </>
        ) : (
          <Button
            type="button"
            onClick={startWebCall}
            className="w-full rounded-xl"
            style={{ backgroundColor: accentColor, color: accentText }}
          >
            <Phone /> Start web call
          </Button>
        )}
      </div>
    </div>
  );
}
