import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Check, Clock, Copy, ExternalLink, Globe, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { adminUpdateRestaurant } from "@/lib/admin.functions";
import { getGhlIntegration } from "@/lib/ghl.functions";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";
import { WIDGET_COLOR_PRESETS, normaliseHexColor } from "@/lib/widget-theme";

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
        {[
          { label: "Midnight", hex: "#0d1424" },
          ...WIDGET_COLOR_PRESETS.filter((p) => p.hex !== "#0f172a"),
        ].map((preset) => (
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

/**
 * Admin-only panel for copying the whitelabeled website chat/voice widget embed snippet
 * and the table reservation embed code. Restaurant owners cannot access this panel.
 */
export function AdminWebsiteEmbedPanel({
  restaurantId,
  slug,
  reservationsEnabled,
  aiPaused = false,
  bookingColor,
}: {
  restaurantId: string;
  slug: string;
  reservationsEnabled: boolean;
  aiPaused?: boolean;
  bookingColor?: string | undefined;
}) {
  const queryClient = useQueryClient();
  const savedReserveColor = normaliseHexColor(bookingColor, "#0d1424");
  const [copiedWidget, setCopiedWidget] = useState(false);
  const [copiedReserve, setCopiedReserve] = useState(false);
  const [reserveColor, setReserveColor] = useState(savedReserveColor);

  useEffect(() => {
    setReserveColor(savedReserveColor);
  }, [savedReserveColor]);

  const integrationQuery = useQuery({
    queryKey: ["ghl-integration", restaurantId],
    queryFn: () => getGhlIntegration({ data: { restaurantId } }),
  });

  const saveColorMutation = useMutation({
    mutationFn: (nextColor: string) =>
      adminUpdateRestaurant({ data: { restaurantId, reservation_color: nextColor } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Booking calendar colour saved");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not save booking colour");
    },
  });

  const widgetReady = Boolean(integrationQuery.data?.enabled && integrationQuery.data?.webWidgetId);
  const safeReserveColor = normaliseHexColor(reserveColor, "#0d1424");

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : PHONE_PUBLIC_ORIGIN;

  const embedCode = `<script src="${origin}/api/public/widget/embed.js?restaurant=${encodeURIComponent(slug)}" async></script>`;
  const directUrl = `${origin}/widget/${encodeURIComponent(slug)}`;

  const reserveParams = new URLSearchParams({ restaurant: slug });
  if (safeReserveColor !== savedReserveColor) {
    reserveParams.set("color", safeReserveColor);
  }
  const reserveEmbedCode = `<div id="dineline-reservations"></div>\n<script src="${origin}/api/public/widget/reserve.js?${reserveParams.toString()}" async></script>`;
  const reserveDirectUrl =
    safeReserveColor !== savedReserveColor
      ? `${origin}/reserve/${encodeURIComponent(slug)}?color=${encodeURIComponent(safeReserveColor)}`
      : `${origin}/reserve/${encodeURIComponent(slug)}`;

  async function copyWidgetCode() {
    if (!widgetReady) return;
    await navigator.clipboard.writeText(embedCode);
    setCopiedWidget(true);
    toast.success("Website embed code copied");
    window.setTimeout(() => setCopiedWidget(false), 2000);
  }

  async function copyReserveCode() {
    await navigator.clipboard.writeText(reserveEmbedCode);
    setCopiedReserve(true);
    toast.success("Reservation embed code copied");
    window.setTimeout(() => setCopiedReserve(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="space-y-5 rounded-2xl border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Globe className="size-5" />
              </span>
              <div>
                <h3 className="font-sans text-lg font-semibold">
                  Website chat &amp; voice widget embed
                </h3>
                <p className="text-xs text-muted-foreground">
                  Admin-only whitelabel script for the restaurant&apos;s website. Hidden from
                  owners.
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                !widgetReady
                  ? "bg-muted text-muted-foreground"
                  : aiPaused
                    ? "bg-warning/15 text-warning"
                    : "bg-primary/10 text-primary"
              }`}
            >
              {integrationQuery.isLoading
                ? "Checking…"
                : !widgetReady
                  ? "Widget ID not set"
                  : aiPaused
                    ? "AI paused"
                    : "Widget active"}
            </span>
          </div>

          {integrationQuery.isLoading ? (
            <div className="flex items-center gap-2 rounded-xl border bg-muted/30 p-4 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Checking widget configuration…
            </div>
          ) : widgetReady ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Paste before &lt;/body&gt; on the restaurant&apos;s website
              </p>
              <div className="rounded-xl border bg-muted/40 p-4">
                <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs leading-6 text-foreground">
                  {embedCode}
                </pre>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => void copyWidgetCode()}>
                  {copiedWidget ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copiedWidget ? "Copied" : "Copy embed code"}
                </Button>
                <Button asChild variant="outline">
                  <a href={directUrl} target="_blank" rel="noreferrer">
                    Open standalone widget <ExternalLink className="size-4" />
                  </a>
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-xl border border-dashed bg-muted/30 p-4 text-sm">
              <Clock className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <div>
                <p className="font-semibold text-foreground">Widget ID has not been saved yet</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Enable the integration and save the Chat Widget ID in the{" "}
                  <strong>GoHighLevel</strong> tab first, then copy the whitelabel embed code here.
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="flex min-h-[460px] flex-col justify-between rounded-2xl border bg-muted/30 p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
              Widget preview
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {widgetReady
                ? "Live standalone widget preview."
                : "Preview appears once the widget is enabled in the GoHighLevel tab."}
            </p>
          </div>
          {widgetReady ? (
            <div className="mt-4 flex flex-1 items-center justify-center">
              <div className="h-[380px] w-full max-w-[360px] overflow-hidden rounded-2xl border bg-background shadow-lg">
                <iframe
                  src={`/widget/${encodeURIComponent(slug)}`}
                  allow="microphone"
                  title="Website widget preview"
                  className="h-full w-full border-0"
                />
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed bg-background/60 p-6 text-center">
              <Clock className="size-7 text-muted-foreground" />
              <p className="mt-2 text-xs text-muted-foreground">Pending widget activation</p>
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="space-y-5 rounded-2xl border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <CalendarDays className="size-5" />
              </span>
              <div>
                <h3 className="font-sans text-lg font-semibold">Table reservation embed</h3>
                <p className="text-xs text-muted-foreground">
                  Inline booking calendar snippet for the restaurant&apos;s website.
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                reservationsEnabled ? "bg-primary/10 text-primary" : "bg-warning/15 text-warning"
              }`}
            >
              {reservationsEnabled ? "Booking active" : "Reservations off"}
            </span>
          </div>

          <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
            <ColorSwatchPicker
              label="Booking header & button colour"
              value={safeReserveColor}
              onChange={setReserveColor}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Save to apply this colour to the public booking page and embed automatically.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saveColorMutation.isPending || safeReserveColor === savedReserveColor}
                onClick={() => saveColorMutation.mutate(safeReserveColor)}
              >
                {saveColorMutation.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
                {safeReserveColor === savedReserveColor ? "Saved" : "Save colour"}
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border bg-muted/40 p-4">
              <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs leading-6 text-foreground">
                {reserveEmbedCode}
              </pre>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void copyReserveCode()}>
                {copiedReserve ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copiedReserve ? "Copied" : "Copy reservation code"}
              </Button>
              <Button asChild variant="outline">
                <a href={reserveDirectUrl} target="_blank" rel="noreferrer">
                  Open booking page <ExternalLink className="size-4" />
                </a>
              </Button>
            </div>
          </div>
        </section>

        <section className="flex min-h-[460px] flex-col justify-between rounded-2xl border bg-muted/30 p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
              Reservation embed preview
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Live calendar, slot availability, and booking confirmation card.
            </p>
          </div>
          <div className="mt-4 flex flex-1 items-center justify-center">
            <div className="h-[380px] w-full max-w-[380px] overflow-hidden rounded-2xl border bg-background shadow-lg">
              <iframe
                src={`/reserve/${encodeURIComponent(slug)}?color=${encodeURIComponent(safeReserveColor)}`}
                title="Reservation embed preview"
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
