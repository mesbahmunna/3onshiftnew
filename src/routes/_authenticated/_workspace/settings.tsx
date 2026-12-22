import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { PageHeading } from "@/components/app-shell";
import { PlanFeatureGate } from "@/components/plan-feature-gate";
import { SubscriptionPanel } from "@/components/subscription-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  RestaurantDetailsForm,
  OrderingRulesForm,
  ReservationRulesForm,
  VoiceSettingsForm,
} from "@/components/restaurant-settings-forms";
import { AdminWebsiteEmbedPanel } from "@/components/admin-website-embed-panel";
import { GhlIntegrationPanel } from "@/components/ghl-integration-panel";
import { PayoutSetup } from "@/components/payout-setup";
import { NotificationSettings } from "@/components/notification-settings";
import { KitchenPrinterSettings } from "@/components/kitchen-printer-settings";
import { OpeningHoursEditor } from "@/components/opening-hours-editor";
import { ReservationSettingsTools } from "@/components/reservation-settings-tools";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getIsPlatformAdmin } from "@/lib/admin.functions";
import { updateProfile, updateRestaurant } from "@/lib/workspace.functions";

const SETTINGS_TABS = new Set([
  "restaurant",
  "hours",
  "ordering",
  "printer",
  "reservations",
  "voice",
  "phone",
  "website",
  "payments",
  "subscription",
  "notifications",
  "account",
]);

export const Route = createFileRoute("/_authenticated/_workspace/settings")({
  validateSearch: (search: Record<string, unknown>) => {
    const raw = typeof search["tab"] === "string" ? search["tab"] : "restaurant";
    const normalized =
      raw === "rules"
        ? "reservations"
        : raw === "plan" || raw === "package"
          ? "subscription"
          : raw === "ghl"
            ? "phone"
            : raw;
    const tab = SETTINGS_TABS.has(normalized) ? normalized : "restaurant";
    return { tab };
  },
  head: () => ({
    meta: [
      { title: "Restaurant settings | 3onShift" },
      {
        name: "description",
        content:
          "Manage your restaurant profile, hours, service rules, receptionist and staff account.",
      },
      { property: "og:title", content: "3onShift restaurant settings" },
      {
        property: "og:description",
        content: "Control the details and rules used by your AI restaurant receptionist.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { role, restaurant } = useRestaurant();
  const adminQuery = useQuery({
    queryKey: ["is-platform-admin"],
    queryFn: () => getIsPlatformAdmin(),
    staleTime: 60_000,
    retry: false,
  });
  const isAdmin = Boolean(adminQuery.data);
  const activeTab = (tab === "phone" || tab === "website") && !isAdmin ? "restaurant" : tab;
  return (
    <>
      <PageHeading
        eyebrow="Your restaurant"
        title="Settings"
        description="Update the details your team and AI receptionist use every day."
      />
      <Tabs
        value={activeTab}
        onValueChange={(next) => navigate({ search: { tab: next } })}
        className="space-y-6"
      >
        <TabsList className="h-auto flex-wrap justify-start rounded-xl bg-muted p-1">
          <TabsTrigger value="restaurant">Restaurant</TabsTrigger>
          <TabsTrigger value="hours">Opening hours</TabsTrigger>
          <TabsTrigger value="ordering">Ordering</TabsTrigger>
          <TabsTrigger value="printer">Kitchen printer</TabsTrigger>
          <TabsTrigger value="reservations">Reservations</TabsTrigger>
          <TabsTrigger value="voice">Receptionist</TabsTrigger>
          {isAdmin && <TabsTrigger value="phone">GoHighLevel</TabsTrigger>}
          {isAdmin && <TabsTrigger value="website">Website</TabsTrigger>}
          <TabsTrigger value="payments">Payments</TabsTrigger>
          {role === "owner" && <TabsTrigger value="subscription">Package</TabsTrigger>}
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="account">My account</TabsTrigger>
        </TabsList>
        <SettingsCard value="restaurant" title="Restaurant details">
          <RestaurantDetailsForm />
        </SettingsCard>
        <SettingsCard value="hours" title="Opening hours">
          <OpeningHoursEditor restaurantId={useRestaurant().restaurant!.id} />
        </SettingsCard>
        <SettingsCard value="ordering" title="Pickup and delivery rules">
          <OrderingRulesForm />
        </SettingsCard>
        <SettingsCard value="printer" title="Kitchen printer">
          <KitchenPrinterSettings />
        </SettingsCard>
        <SettingsCard value="reservations" title="Reservation rules">
          <PlanFeatureGate service="reservations">
            <ReservationRulesForm />
            <ReservationSettingsTools />
          </PlanFeatureGate>
        </SettingsCard>
        <SettingsCard value="voice" title="AI receptionist">
          <VoiceSettingsForm />
        </SettingsCard>
        {isAdmin && (
          <SettingsCard value="phone" title="GoHighLevel integration">
            <GhlIntegrationPanel restaurantId={restaurant!.id} />
          </SettingsCard>
        )}
        {isAdmin && (
          <SettingsCard value="website" title="Website embed">
            <AdminWebsiteEmbedPanel
              restaurantId={restaurant!.id}
              slug={restaurant!.slug}
              reservationsEnabled={restaurant!.reservations_enabled}
              aiPaused={restaurant!.ai_paused}
              bookingColor={restaurant!.reservation_color}
            />
          </SettingsCard>
        )}
        <SettingsCard value="payments" title="Payouts to your bank">
          <PayoutSetup />
          <p className="mt-4 text-sm text-muted-foreground">
            See your balance and payouts on the{" "}
            <Link to="/finance" className="font-medium underline underline-offset-4">
              Finance page
            </Link>
            .
          </p>
        </SettingsCard>
        {role === "owner" && (
          <SettingsCard value="subscription" title="Your package">
            <SubscriptionPanel />
          </SettingsCard>
        )}
        <SettingsCard value="notifications" title="Your notifications">
          <NotificationSettings />
        </SettingsCard>
        <SettingsCard value="account" title="My profile">
          <ProfileForm />
        </SettingsCard>
      </Tabs>
    </>
  );
}
function SettingsCard({
  value,
  title,
  children,
}: {
  value: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <TabsContent
      value={value}
      className="max-w-4xl rounded-3xl border bg-card p-5 shadow-sm sm:p-7"
    >
      <h2 className="mb-6 text-2xl font-semibold">{title}</h2>
      {children}
    </TabsContent>
  );
}
function ProfileForm() {
  const { workspace, restaurant, refresh } = useRestaurant();
  const [name, setName] = useState(workspace?.profile?.display_name ?? "");
  const [phone, setPhone] = useState(workspace?.profile?.phone ?? "");
  const [saving, setSaving] = useState(false);
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ data: { displayName: name, phone } });
      await refresh();
      toast.success("Your profile is saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <form onSubmit={save} className="max-w-xl space-y-4">
        <div className="space-y-2">
          <Label>Your display name</Label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>Your contact phone (optional)</Label>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+61 400 000 000"
          />
        </div>
        <Button disabled={saving}>
          {saving && <LoaderCircle className="animate-spin" />}Save my profile
        </Button>
      </form>
      <div className="my-8 border-t" />
      <h3 className="font-sans text-base font-semibold">Receptionist availability</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        Pause new AI orders and reservations without deleting any existing records.
      </p>
      <Button
        variant="outline"
        className="mt-4"
        onClick={async () => {
          await updateRestaurant({
            data: { restaurantId: restaurant!.id, ai_paused: !restaurant!.ai_paused },
          });
          await refresh();
          toast.success(restaurant!.ai_paused ? "Receptionist resumed" : "Receptionist paused");
        }}
      >
        {restaurant!.ai_paused ? "Resume receptionist" : "Pause receptionist"}
      </Button>
    </>
  );
}
