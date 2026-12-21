import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Check, Clock, Copy, ExternalLink, Globe, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { PageHeading } from "@/components/app-shell";
import { PlanFeatureGate, useServiceGate } from "@/components/plan-feature-gate";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";
import { getWebsiteGhlWidget } from "@/lib/ghl.functions";
import { WIDGET_COLOR_PRESETS, normaliseHexColor } from "@/lib/widget-theme";

export const Route = createFileRoute("/_authenticated/_workspace/website")({
  head: () => ({
    meta: [
      { title: "Website integration | 3onShift" },
      {
        name: "description",
        content: "Connect restaurant chat, voice and online table bookings to your website.",
      },
      { property: "og:title", content: "Website integration | 3onShift" },
      {
        property: "og:description",
        content: "Connect restaurant chat, voice and online table bookings to your website.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WebsiteIntegrationPage,
});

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
  const [reserveColor, setReserveColor] = useState("#0f172a");

  const widgetStatusQuery = useQuery({
    queryKey: ["website-ghl-widget", r.id],
    queryFn: () => getWebsiteGhlWidget({ data: { restaurantId: r.id } }),
  });
  const widgetReady = Boolean(widgetStatusQuery.data?.ready);

  const safeReserveColor = normaliseHexColor(reserveColor);

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : PHONE_PUBLIC_ORIGIN;

  const embedCode = `<script src="${origin}/api/public/widget/embed.js?restaurant=${encodeURIComponent(r.slug)}" async></script>`;
  const directUrl = `${origin}/widget/${encodeURIComponent(r.slug)}`;

  const reserveParams = new URLSearchParams({
    restaurant: r.slug,
    color: safeReserveColor,
  });
  const reserveEmbedCode = `<div id="dineline-reservations"></div>\n<script src="${origin}/api/public/widget/reserve.js?${reserveParams.toString()}" async></script>`;
  const reserveDirectUrl = `${origin}/reserve/${encodeURIComponent(r.slug)}?color=${encodeURIComponent(safeReserveColor)}`;

  async function copyCode() {
    if (!widgetReady) return;
    await navigator.clipboard.writeText(embedCode);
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
        description="Embed your AI chat & voice widget and online table booking form onto your website."
        actions={
          websiteGate.allowed && widgetReady ? (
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
                  <h2 className="font-sans text-lg font-semibold">
                    Website chat &amp; voice embed
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Works on WordPress, Wix, Squarespace, Shopify, or any HTML site.
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  !widgetReady
                    ? "bg-muted text-muted-foreground"
                    : r.ai_paused
                      ? "bg-warning/15 text-warning"
                      : "bg-primary/10 text-primary"
                }`}
              >
                {widgetStatusQuery.isLoading
                  ? "Checking…"
                  : !widgetReady
                    ? "Pending setup"
                    : r.ai_paused
                      ? "Receptionist paused"
                      : "Widget active"}
              </span>
            </div>

            {widgetStatusQuery.isLoading ? (
              <div className="flex items-center gap-2 rounded-2xl border bg-muted/30 p-5 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" />
                Checking widget status…
              </div>
            ) : widgetReady ? (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Paste this code before &lt;/body&gt; on your website
                </p>
                <div className="rounded-2xl border bg-muted/50 p-4">
                  <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs leading-6 text-foreground">
                    {embedCode}
                  </pre>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button type="button" onClick={copyCode} className="rounded-xl">
                    {copied ? <Check /> : <Copy />}
                    {copied ? "Copied" : "Copy embed code"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-2xl border border-dashed bg-muted/30 p-5 text-sm">
                <Clock className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="font-semibold text-foreground">
                    Website chat &amp; voice widget is not active yet
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Our team is configuring your website chat and voice assistant. Once activated,
                    your embed script will appear here ready to copy onto your site.
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className="flex min-h-[540px] flex-col justify-between rounded-3xl border bg-muted/30 p-5 shadow-sm">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
                Widget preview
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {widgetReady
                  ? "Live view of your website chat & voice assistant."
                  : "Preview becomes available once our team activates your widget."}
              </p>
            </div>

            {widgetReady ? (
              <div className="mt-4 flex flex-1 items-center justify-center">
                <div className="h-[460px] w-full max-w-[380px] overflow-hidden rounded-2xl border bg-background shadow-xl">
                  <iframe
                    src={`/widget/${encodeURIComponent(r.slug)}`}
                    allow="microphone"
                    title="Website widget preview"
                    className="h-full w-full border-0"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed bg-background/60 p-6 text-center">
                <Clock className="size-8 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium text-foreground">Pending activation</p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Your embed code and live widget preview will appear automatically as soon as setup
                  is completed.
                </p>
              </div>
            )}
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
                  r.reservations_enabled
                    ? "bg-primary/10 text-primary"
                    : "bg-warning/15 text-warning"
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
