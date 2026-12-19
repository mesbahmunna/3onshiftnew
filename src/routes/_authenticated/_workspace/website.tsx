import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Bot,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  Globe,
  MessageSquare,
  Phone,
  Sparkles,
  Utensils,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeading } from "@/components/app-shell";
import { PlanFeatureGate, useServiceGate } from "@/components/plan-feature-gate";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";
import { getWebsiteGhlWidget } from "@/lib/ghl.functions";
import { buildGhlEmbedCode } from "@/lib/ghl-widget";
import {
  WIDGET_BRAND_NAME,
  WIDGET_COLOR_PRESETS,
  WIDGET_ICONS,
  contrastTextColor,
  normaliseHexColor,
  type WidgetIconId,
} from "@/lib/widget-theme";

export const Route = createFileRoute("/_authenticated/_workspace/website")({
  head: () => ({
    meta: [
      { title: "Website integration | 3onShift" },
      { name: "description", content: "Connect restaurant chat, voice and online table bookings to your website." },
      { property: "og:title", content: "Website integration | 3onShift" },
      { property: "og:description", content: "Connect restaurant chat, voice and online table bookings to your website." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WebsiteIntegrationPage,
});

const ICON_COMPONENTS: Record<WidgetIconId, typeof Bot> = {
  bot: Bot,
  chat: MessageSquare,
  phone: Phone,
  sparkles: Sparkles,
  utensils: Utensils,
};

function ColorSwatchPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (nextHex: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap items-center gap-2">
        {WIDGET_COLOR_PRESETS.map((preset) => (
          <button
            key={preset.hex}
            type="button"
            onClick={() => onChange(preset.hex)}
            title={preset.label}
            aria-label={preset.label}
            style={{ backgroundColor: preset.hex }}
            className={`size-8 rounded-full border-2 transition-transform ${
              value === preset.hex ? "scale-110 border-foreground" : "border-white"
            }`}
          />
        ))}
        <label className="ml-1 inline-flex items-center gap-2 rounded-xl border bg-background px-2.5 py-1 text-xs">
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label="Pick custom colour"
            className="size-5 cursor-pointer border-0 bg-transparent p-0"
          />
          <span className="font-mono uppercase">{value}</span>
        </label>
      </div>
    </div>
  );
}

function WebsiteIntegrationPage() {
  const { restaurant } = useRestaurant();
  const r = restaurant!;
  const websiteGate = useServiceGate("website_widget");
  const [copied, setCopied] = useState(false);
  const [copiedReserve, setCopiedReserve] = useState(false);
  const [menuOpen, setMenuOpen] = useState(true);
  const [previewMode, setPreviewMode] = useState<"chat" | "talk" | null>(null);

  const [color, setColor] = useState("#0f172a");
  const [reserveColor, setReserveColor] = useState("#0f172a");
  const [icon, setIcon] = useState<WidgetIconId>("bot");
  const [label, setLabel] = useState("Ask AI");

  const ghlWidgetQuery = useQuery({
    queryKey: ["website-ghl-widget", r.id],
    queryFn: () => getWebsiteGhlWidget({ data: { restaurantId: r.id } }),
  });
  const ghlWidget = ghlWidgetQuery.data ?? null;
  const ghlEmbedCode =
    ghlWidget?.mode === "ghl" && ghlWidget.widgetId
      ? buildGhlEmbedCode({ widgetId: ghlWidget.widgetId, scriptUrl: ghlWidget.scriptUrl })
      : null;

  const safeColor = normaliseHexColor(color);
  const safeReserveColor = normaliseHexColor(reserveColor);
  const textColor = contrastTextColor(safeColor);
  const FabIcon = ICON_COMPONENTS[icon];

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : PHONE_PUBLIC_ORIGIN;

  const params = new URLSearchParams({
    restaurant: r.slug,
    color: safeColor,
    icon,
    label: label.trim(),
  });
  const embedCode = `<script src="${origin}/api/public/widget/embed.js?${params.toString()}" async></script>`;
  const activeEmbedCode = ghlEmbedCode ?? embedCode;
  const directUrl = `${origin}/widget/${encodeURIComponent(r.slug)}?color=${encodeURIComponent(safeColor)}`;

  const reserveParams = new URLSearchParams({
    restaurant: r.slug,
    color: safeReserveColor,
  });
  const reserveEmbedCode = `<div id="dineline-reservations"></div>\n<script src="${origin}/api/public/widget/reserve.js?${reserveParams.toString()}" async></script>`;
  const reserveDirectUrl = `${origin}/reserve/${encodeURIComponent(r.slug)}?color=${encodeURIComponent(safeReserveColor)}`;

  async function copyCode() {
    await navigator.clipboard.writeText(activeEmbedCode);
    setCopied(true);
    toast.success("Website embed code copied");
    setTimeout(() => setCopied(false), 2000);
  }

  async function copyReserveCode() {
    await navigator.clipboard.writeText(reserveEmbedCode);
    setCopiedReserve(true);
    toast.success("Reservation embed code copied");
    setTimeout(() => setCopiedReserve(false), 2000);
  }

  return (
    <div className="space-y-8">
      <PageHeading
        eyebrow="Website widget"
        title="Website integration"
        description="Customise your floating AI button to match your website, then paste the embed code onto any page."
        actions={
          websiteGate.allowed ? (
            <Button asChild variant="outline" size="sm">
              <a href={directUrl} target="_blank" rel="noreferrer">
                Open standalone widget <ExternalLink />
              </a>
            </Button>
          ) : undefined
        }
      />

      <PlanFeatureGate service="website_widget">
        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="space-y-6 rounded-3xl border bg-card p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Globe className="size-5" />
              </span>
              <div>
                <h2 className="font-sans text-lg font-semibold">Customise &amp; embed</h2>
                <p className="text-xs text-muted-foreground">
                  Works on WordPress, Wix, Squarespace, Shopify, or any HTML site.
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                r.ai_paused ? "bg-warning/15 text-warning" : "bg-primary/10 text-primary"
              }`}
            >
              {r.ai_paused ? "Receptionist paused" : "Widget active"}
            </span>
          </div>

          {!ghlEmbedCode && (
            <div className="space-y-4 rounded-2xl border bg-muted/30 p-4">
              <ColorSwatchPicker label="Button colour" value={safeColor} onChange={setColor} />

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Button icon</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {WIDGET_ICONS.map((opt) => {
                      const IconComp = ICON_COMPONENTS[opt.id];
                      const active = icon === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setIcon(opt.id)}
                          aria-label={opt.label}
                          title={opt.label}
                          className={`flex size-10 items-center justify-center rounded-xl border transition-colors ${
                            active
                              ? "border-primary bg-primary/10 text-primary"
                              : "bg-background text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <IconComp className="size-4" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="widget-button-label">Button label (blank = icon only)</Label>
                  <Input
                    id="widget-button-label"
                    maxLength={28}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Ask AI"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {ghlEmbedCode && (
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3.5 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">
                  GoHighLevel Web Chat &amp; Web Call Widget is active
                </p>
                <p className="mt-1">
                  This embeds your GHL Sub-Account Chat &amp; Voice AI widget directly. Any existing{" "}
                  <code className="rounded bg-background px-1">/api/public/widget/embed.js</code>{" "}
                  snippet on your site also switches to this GHL widget automatically.{" "}
                  <Link
                    to="/settings"
                    search={{ tab: "phone" }}
                    className="font-medium text-primary underline underline-offset-2"
                  >
                    Manage in GHL settings
                  </Link>
                  .
                </p>
              </div>
            )}
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {ghlEmbedCode
                ? "GoHighLevel Web Chat & Web Call Embed Code (paste before </body>)"
                : "Paste this code before </body> on your website"}
            </p>
            <div className="rounded-2xl border bg-muted/50 p-4">
              <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs leading-6 text-foreground">
                {activeEmbedCode}
              </pre>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" onClick={copyCode} className="rounded-xl">
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy embed code"}
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link to="/settings" search={{ tab: "voice" }}>
                  Customise greeting &amp; voice
                </Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="relative flex min-h-[560px] flex-col justify-between overflow-hidden rounded-3xl border bg-muted/30 p-5 shadow-sm">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
              Interactive preview
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Live preview of your bottom-right button with Chat and Talk options.
            </p>
          </div>

          <div className="mt-4 flex flex-1 flex-col items-end justify-end gap-3">
            {previewMode && (
              <div className="h-[440px] w-full max-w-[360px] overflow-hidden rounded-2xl border bg-background shadow-xl">
                <iframe
                  src={`/widget/${encodeURIComponent(r.slug)}?mode=${previewMode}&color=${encodeURIComponent(safeColor)}`}
                  allow="microphone"
                  title="Website widget preview"
                  className="h-full w-full border-0"
                />
              </div>
            )}

            {!previewMode && menuOpen && (
              <div className="w-64 space-y-1.5 rounded-2xl border bg-card p-2 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode("chat");
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-muted"
                >
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: safeColor, color: textColor }}
                  >
                    <MessageSquare className="size-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">Chat</span>
                    <span className="block text-xs text-muted-foreground">
                      Message &amp; order live
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode("talk");
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-muted"
                >
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: safeColor, color: textColor }}
                  >
                    <Phone className="size-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">Talk</span>
                    <span className="block text-xs text-muted-foreground">
                      Start a live web call
                    </span>
                  </span>
                </button>
                <p className="border-t pt-1.5 text-center text-[11px] text-muted-foreground">
                  Powered by{" "}
                  <span className="font-semibold text-foreground">{WIDGET_BRAND_NAME}</span>
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (previewMode) {
                  setPreviewMode(null);
                  setMenuOpen(false);
                } else {
                  setMenuOpen((v) => !v);
                }
              }}
              style={{ backgroundColor: safeColor, color: textColor }}
              className="inline-flex h-14 min-w-14 items-center justify-center gap-2.5 rounded-full px-5 text-sm font-semibold shadow-lg transition-transform hover:-translate-y-0.5"
            >
              {previewMode ? (
                <>
                  <X className="size-4" /> Close
                </>
              ) : (
                <>
                  <FabIcon className="size-5" />
                  {label.trim() && <span>{label.trim()}</span>}
                </>
              )}
            </button>
          </div>
        </section>
      </div>
      </PlanFeatureGate>

      <PlanFeatureGate service="reservations">
        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="space-y-6 rounded-3xl border bg-card p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <CalendarDays className="size-5" />
              </span>
              <div>
                <h2 className="font-sans text-lg font-semibold">Table reservation embed</h2>
                <p className="text-xs text-muted-foreground">
                  Embed an inline calendar &amp; booking form directly on your website&apos;s
                  reservations page.
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                r.reservations_enabled ? "bg-primary/10 text-primary" : "bg-warning/15 text-warning"
              }`}
            >
              {r.reservations_enabled ? "Booking active" : "Reservations off"}
            </span>
          </div>

          <div className="space-y-4 rounded-2xl border bg-muted/30 p-4">
            <ColorSwatchPicker
              label="Booking header & button colour"
              value={safeReserveColor}
              onChange={setReserveColor}
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Paste this code where you want the booking form to appear
            </p>
            <div className="rounded-2xl border bg-muted/50 p-4">
              <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs leading-6 text-foreground">
                {reserveEmbedCode}
              </pre>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" onClick={copyReserveCode} className="rounded-xl">
                {copiedReserve ? <Check /> : <Copy />}
                {copiedReserve ? "Copied" : "Copy reservation code"}
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <a href={reserveDirectUrl} target="_blank" rel="noreferrer">
                  Open booking page <ExternalLink />
                </a>
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link to="/settings" search={{ tab: "reservations" }}>
                  Booking capacity &amp; rules
                </Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="flex min-h-[540px] flex-col justify-between rounded-3xl border bg-muted/30 p-5 shadow-sm">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
              Reservation embed preview
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Live calendar, time-slot availability, and booking confirmation card.
            </p>
          </div>
          <div className="mt-4 flex flex-1 items-center justify-center">
            <div className="h-[460px] w-full max-w-[400px] overflow-hidden rounded-2xl border bg-background shadow-xl">
              <iframe
                src={`/reserve/${encodeURIComponent(r.slug)}?color=${encodeURIComponent(safeReserveColor)}`}
                title="Reservation embed preview"
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </section>
      </div>
      </PlanFeatureGate>
    </div>
  );
}
