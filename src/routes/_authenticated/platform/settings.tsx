import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, MapPin, PhoneCall, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { PlatformSettingsPanel } from "@/components/admin-platform-settings";
import { Button } from "@/components/ui/button";
import { getAdminSettings } from "@/lib/admin.functions";
import { testPlacesConnection } from "@/lib/places.functions";

export const Route = createFileRoute("/_authenticated/platform/settings")({
  head: () => ({
    meta: [
      { title: "Platform connections | 3onShift" },
      {
        name: "description",
        content: "Review 3onShift service connections and configuration status.",
      },
      { property: "og:title", content: "Platform connections | 3onShift" },
      {
        property: "og:description",
        content: "Review 3onShift service connections and configuration status.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminSettingsPage,
});

function AdminSettingsPage() {
  const query = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => getAdminSettings(),
  });
  const testPlacesFn = useServerFn(testPlacesConnection);
  const testPlaces = useMutation({
    mutationFn: () => testPlacesFn(),
    onSuccess: (res) => {
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Test failed"),
  });

  if (query.isLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoaderCircle className="size-7 animate-spin text-primary" />
      </div>
    );
  }
  if (query.error || !query.data) {
    return (
      <div className="rounded-2xl border bg-card p-6 text-sm text-destructive">
        {query.error instanceof Error ? query.error.message : "Could not load settings"}
      </div>
    );
  }

  const s = query.data;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Configuration</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Platform settings &amp; integrations
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Managed secrets live in your Vercel / environment variables. Verify live connectivity below.
        </p>
      </div>

      <PlatformSettingsPanel />

      <section className="rounded-2xl border bg-card p-6 text-sm leading-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <MapPin className="size-4 text-primary" /> Google Maps / Places API
          </h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              s.googlePlacesConfigured
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {s.googlePlacesConfigured ? "Configured" : "Not configured"}
          </span>
        </div>
        <p className="mt-2 text-muted-foreground">
          Secret key name:{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-foreground">
            GOOGLE_PLACES_API_KEY
          </code>
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={testPlaces.isPending}
            onClick={() => testPlaces.mutate()}
          >
            {testPlaces.isPending && <LoaderCircle className="animate-spin" />}
            Test Google Places key
          </Button>
          {testPlaces.data && (
            <span
              className={testPlaces.data.ok ? "text-xs text-primary" : "text-xs text-destructive"}
            >
              {testPlaces.data.message}
            </span>
          )}
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-6 text-sm leading-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <PhoneCall className="size-4 text-primary" /> Twilio Voice &amp; SMS
          </h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              s.twilio.connected && s.twilio.signing
                ? "bg-primary/10 text-primary"
                : "bg-destructive/10 text-destructive"
            }`}
          >
            {s.twilio.connected && s.twilio.signing ? "Connected & signed" : "Check secrets"}
          </span>
        </div>
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Expected voice webhook URL</dt>
            <dd className="font-mono text-xs">{s.expectedVoiceUrl}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Webhook signature verification</dt>
            <dd className="text-xs">
              {s.twilio.signing ? "TWILIO_AUTH_TOKEN present" : "Missing TWILIO_AUTH_TOKEN"}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border bg-card p-6 text-sm leading-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Sparkles className="size-4 text-primary" /> Direct AI Providers
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                s.geminiConfigured
                  ? "bg-primary/10 text-primary"
                  : "bg-destructive/10 text-destructive"
              }`}
            >
              {s.geminiConfigured ? "Gemini Connected" : "Missing GEMINI_API_KEY"}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                s.aiGatewayConfigured
                  ? "bg-primary/10 text-primary"
                  : "bg-destructive/10 text-destructive"
              }`}
            >
              {s.aiGatewayConfigured ? "OpenAI Connected" : "Missing OPENAI_API_KEY"}
            </span>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Receptionist reasoning model:{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">
            {s.receptionistModel}
          </code>{" "}
          (Premium calls, website chat and Talk; phone voice Google Chirp3-HD) · Economy call
          model:{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">
            {s.economyCallModel}
          </code>{" "}
          (phone voice Amazon Polly Neural where the language has one) · Menu &amp; prompt model:{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">
            {s.geminiModel}
          </code>
        </p>
      </section>
    </div>
  );
}
