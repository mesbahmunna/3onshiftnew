import { useState } from "react";
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ExternalLink,
  Globe,
  Lock,
  LogOut,
  MapPin,
  ShieldCheck,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { GhlIntegrationPanel } from "@/components/ghl-integration-panel";
import { GooglePlaceSearch } from "@/components/google-place-search";
import { PlanUpgradeBanner, useServiceGate } from "@/components/plan-feature-gate";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useRestaurant, WorkspaceError, WorkspaceLoading } from "@/components/restaurant-provider";
import { getIsPlatformAdmin } from "@/lib/admin.functions";
import { saveOpeningHours, updateRestaurant } from "@/lib/workspace.functions";
import {
  RestaurantDetailsForm,
  OrderingRulesForm,
  ReservationRulesForm,
  VoiceSettingsForm,
} from "@/components/restaurant-settings-forms";
import { OpeningHoursEditor } from "@/components/opening-hours-editor";
import { MenuManager } from "@/components/menu-manager";
import { supabase } from "@/integrations/supabase/client";
import { STATE_TIMEZONES } from "@/lib/format";
import { getWebsiteGhlWidget } from "@/lib/ghl.functions";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";
import type { ParsedGooglePlace } from "@/lib/places";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [
      { title: "Set up your restaurant | 3onShift" },
      {
        name: "description",
        content:
          "Guided restaurant setup for your AI phone receptionist, menu, orders, website widget, and reservations.",
      },
      { property: "og:title", content: "Set up your 3onShift receptionist" },
      {
        property: "og:description",
        content: "Four guided steps from restaurant details to your first test call.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OnboardingPage,
});

const BASE_STEPS = ["Restaurant & hours", "Your menu", "Rules & channels"] as const;
const ADMIN_STEPS = [...BASE_STEPS, "GoHighLevel"] as const;

async function applyGooglePlaceToRestaurant(restaurantId: string, place: ParsedGooglePlace) {
  await updateRestaurant({
    data: {
      restaurantId,
      name: place.name || undefined,
      phone: place.phone || undefined,
      address_line1: place.address_line1 || undefined,
      suburb: place.suburb || undefined,
      state: place.state,
      postcode: place.postcode || undefined,
      timezone: STATE_TIMEZONES[place.state] ?? "Australia/Melbourne",
      cuisine_type: place.cuisine_type || undefined,
      description: place.description || undefined,
      pickup_enabled: place.pickup_enabled,
      delivery_enabled: place.delivery_enabled,
    },
  });
  if (place.opening_hours?.length === 7) {
    await saveOpeningHours({ data: { restaurantId, hours: place.opening_hours } });
  }
}

function OnboardingPage() {
  const { restaurant, isLoading, error } = useRestaurant();

  if (isLoading) return <WorkspaceLoading />;
  if (error) return <WorkspaceError message={error.message} />;
  if (!restaurant) return <NoAssignedRestaurant />;

  if (restaurant.onboarding_step >= 5 || restaurant.is_live) {
    return <Navigate to="/dashboard" replace />;
  }

  return <GuidedOnboarding key={restaurant.id} initialStep={restaurant.onboarding_step} />;
}

function GuidedOnboarding({ initialStep }: { initialStep: number }) {
  const { restaurant } = useRestaurant();
  const [step, setStep] = useState(initialStep || 1);
  const adminQuery = useQuery({
    queryKey: ["is-platform-admin"],
    queryFn: () => getIsPlatformAdmin(),
    staleTime: 60_000,
    retry: false,
  });
  const isAdmin = Boolean(adminQuery.data);
  const steps = isAdmin ? ADMIN_STEPS : BASE_STEPS;
  const maxStep = steps.length;
  const currentStep = Math.min(Math.max(step, 1), maxStep);

  async function goTo(next: number) {
    setStep(next);
    await updateRestaurant({ data: { restaurantId: restaurant!.id, onboarding_step: next } });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Brand />
          <Button asChild variant="ghost" size="sm">
            <Link to="/dashboard">
              Go to dashboard <ArrowRight />
            </Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto grid max-w-7xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[260px_1fr] lg:py-12">
        <aside>
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
              Guided setup
            </p>
            <h1 className="mt-2 text-2xl font-semibold">Let’s get you call-ready.</h1>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Your progress is saved as you go. Locked features depend on your assigned package and
              never block finishing setup.
            </p>
          </div>
          <ol className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {steps.map((label, index) => {
              const number = index + 1;
              return (
                <li key={label}>
                  <button
                    onClick={() => void goTo(number)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition-colors",
                      currentStep === number
                        ? "bg-sidebar text-sidebar-foreground shadow-sm"
                        : "hover:bg-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                        currentStep > number
                          ? "bg-success text-success-foreground"
                          : currentStep === number
                            ? "bg-primary text-primary-foreground"
                            : "border bg-card text-muted-foreground",
                      )}
                    >
                      {currentStep > number ? <Check className="size-3.5" /> : number}
                    </span>
                    <span className="font-medium">{label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>
        <div className="min-w-0">
          <StepCard
            step={currentStep}
            maxStep={maxStep}
            isAdmin={isAdmin}
            onNext={() => void goTo(Math.min(maxStep, currentStep + 1))}
            onBack={() => void goTo(Math.max(1, currentStep - 1))}
          />
        </div>
      </main>
    </div>
  );
}

function NoAssignedRestaurant() {
  const { workspace } = useRestaurant();
  const navigate = useNavigate();
  const adminQuery = useQuery({
    queryKey: ["is-platform-admin"],
    queryFn: () => getIsPlatformAdmin(),
    staleTime: 60_000,
    retry: false,
  });

  async function signOut() {
    await supabase.auth.signOut();
    await navigate({ to: "/auth", search: { mode: "sign-in" }, replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-5">
      <div className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <Brand />
        </div>
        <div className="rounded-3xl border bg-card p-7 shadow-sm sm:p-9">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
            <Store />
          </span>
          <p className="mt-6 text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Welcome{workspace?.profile?.display_name ? `, ${workspace.profile.display_name}` : ""}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            No restaurant assigned yet.
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Your 3onShift login is ready, but a restaurant workspace has not been linked to this
            account yet. Please contact our team so we can finish provisioning your venue.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {adminQuery.data && (
              <Button asChild className="rounded-full">
                <Link to="/platform">
                  <ShieldCheck className="size-4" /> Open Platform Admin
                </Link>
              </Button>
            )}
            <Button
              asChild
              variant={adminQuery.data ? "outline" : "default"}
              className="rounded-full"
            >
              <Link to="/contact" search={{ topic: "general" }}>
                Contact us <ArrowRight />
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => void signOut()}
            >
              <LogOut className="size-4" /> Sign out
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}

function StepCard({
  step,
  maxStep,
  isAdmin,
  onNext,
  onBack,
}: {
  step: number;
  maxStep: number;
  isAdmin: boolean;
  onNext: () => void;
  onBack: () => void;
}) {
  const { restaurant, refresh } = useRestaurant();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [finishing, setFinishing] = useState(false);
  const websiteGate = useServiceGate("website_widget");
  const bookingGate = useServiceGate("reservations");

  const titles = [
    "Find your restaurant & confirm details",
    "Build the menu your callers hear",
    "Set service rules, channels & receptionist",
    "Connect GoHighLevel & go live",
  ];
  const descriptions = [
    "Auto-fill from Google Maps or review the details and hours your receptionist uses on every call.",
    "Add sections, dishes, prices and choices. You can edit these at any time.",
    "Configure pickup, delivery, your AI voice, and any website or booking tools included in your package.",
    "Connect your GoHighLevel sub-account for phone calls, SMS, and web widgets—or finish now and set it up anytime in Settings.",
  ];

  async function handlePlaceAutoFill(place: ParsedGooglePlace) {
    await applyGooglePlaceToRestaurant(restaurant!.id, place);
    await Promise.all([
      refresh(),
      queryClient.invalidateQueries({ queryKey: ["opening-hours", restaurant!.id] }),
    ]);
    toast.success("Restaurant details and opening hours auto-filled from Google Maps");
  }

  async function handleFinish() {
    setFinishing(true);
    try {
      await updateRestaurant({ data: { restaurantId: restaurant!.id, onboarding_step: 5 } });
      await refresh();
      await navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not finish setup");
    } finally {
      setFinishing(false);
    }
  }

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : PHONE_PUBLIC_ORIGIN;
  const widgetStatusQuery = useQuery({
    queryKey: ["website-ghl-widget", restaurant?.id],
    queryFn: () => getWebsiteGhlWidget({ data: { restaurantId: restaurant!.id } }),
    enabled: Boolean(restaurant?.id),
  });
  const widgetReady = Boolean(widgetStatusQuery.data?.ready);
  const widgetSnippet = `<script src="${origin}/api/public/widget/embed.js?restaurant=${encodeURIComponent(restaurant!.slug)}" async></script>`;

  return (
    <section className="rounded-3xl border bg-card p-5 shadow-sm sm:p-7 lg:p-8">
      <div className="mb-7">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
          Step {step} of {maxStep}
        </p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">{titles[step - 1]}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{descriptions[step - 1]}</p>
      </div>
      {step === 1 && (
        <>
          <div className="mb-7 rounded-2xl border bg-muted/40 p-4">
            <Label className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <MapPin className="size-4 text-primary" /> Auto-fill from Google Maps
            </Label>
            <GooglePlaceSearch onSelect={handlePlaceAutoFill} />
            <p className="mt-2 text-xs text-muted-foreground">
              Selecting your business updates your name, phone, address, service toggles and opening
              hours below.
            </p>
          </div>
          <RestaurantDetailsForm key={restaurant!.updated_at} />
          <div className="my-8 border-t" />
          <h3 className="mb-4 font-sans text-lg font-semibold">Opening hours</h3>
          <OpeningHoursEditor restaurantId={restaurant!.id} />
        </>
      )}
      {step === 2 && <MenuManager compact />}
      {step === 3 && (
        <div className="space-y-10">
          {(restaurant!.pickup_enabled || restaurant!.delivery_enabled) && (
            <div>
              <h3 className="mb-4 font-sans text-lg font-semibold">Pickup &amp; delivery rules</h3>
              <OrderingRulesForm />
            </div>
          )}

          <div
            className={
              restaurant!.pickup_enabled || restaurant!.delivery_enabled ? "border-t pt-8" : ""
            }
          >
            <h3 className="mb-4 font-sans text-lg font-semibold">Website Chat &amp; Talk Widget</h3>
            {websiteGate.allowed ? (
              widgetReady ? (
                <div className="space-y-3 rounded-2xl border bg-muted/30 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Globe className="size-4 text-primary" />
                      Add 3onShift Chat &amp; Voice Widget to your website
                    </div>
                    <Button asChild variant="outline" size="sm" className="rounded-full">
                      <Link to="/website">
                        Open Website page <ExternalLink className="size-3.5" />
                      </Link>
                    </Button>
                  </div>
                  <pre className="overflow-x-auto rounded-xl border bg-background p-3 text-xs">
                    <code>{widgetSnippet}</code>
                  </pre>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
                  Our team is setting up your website chat &amp; voice widget. Once activated, your
                  embed code will appear on the Website page.
                </div>
              )
            ) : (
              <div className="space-y-3">
                <PlanUpgradeBanner service="website_widget" />
                <div className="flex items-center gap-3 rounded-2xl border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
                  <Lock className="size-4 shrink-0" />
                  Website Chat &amp; Talk Widget setup is locked for Phone Orders (Starter).
                </div>
              </div>
            )}
          </div>

          <div className="border-t pt-8">
            <h3 className="mb-4 font-sans text-lg font-semibold">Table bookings</h3>
            {bookingGate.allowed ? (
              <ReservationRulesForm />
            ) : (
              <div className="space-y-3">
                <PlanUpgradeBanner service="reservations" />
                <div className="flex items-center gap-3 rounded-2xl border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
                  <CalendarDays className="size-4 shrink-0" />
                  Table reservation rules and booking embed are locked until you upgrade to
                  Complete. You can skip this section cleanly.
                </div>
              </div>
            )}
          </div>

          <div className="border-t pt-8">
            <h3 className="mb-4 font-sans text-lg font-semibold">AI receptionist</h3>
            <VoiceSettingsForm onSaved={onNext} />
          </div>
        </div>
      )}
      {step === 4 && isAdmin && <GhlIntegrationPanel restaurantId={restaurant!.id} />}
      <div className="mt-8 flex items-center justify-between border-t pt-6">
        <Button variant="ghost" onClick={onBack} disabled={step === 1}>
          <ArrowLeft /> Back
        </Button>
        {step < maxStep ? (
          <Button onClick={onNext}>
            Continue <ArrowRight />
          </Button>
        ) : (
          <Button onClick={() => void handleFinish()} disabled={finishing}>
            {finishing ? "Finishing..." : "Finish setup"} <ArrowRight />
          </Button>
        )}
      </div>
    </section>
  );
}
