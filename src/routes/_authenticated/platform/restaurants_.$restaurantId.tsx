import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, LoaderCircle, MapPin, Plus, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { TypedConfirmDialog } from "@/components/admin-confirm";
import { AdminHistoryList } from "@/components/admin-history-list";
import { AdminNotes } from "@/components/admin-notes";
import { AdminAiTraining } from "@/components/admin-ai-training";
import { GhlIntegrationPanel } from "@/components/ghl-integration-panel";
import {
  AdminMenuTools,
  AdminPayoutTab,
  AdminReservationsTab,
  AdminRestaurantHealth,
} from "@/components/admin-restaurant-extras";
import { GooglePlaceSearch } from "@/components/google-place-search";
import { VoiceAccentFields } from "@/components/voice-accent-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  adminAssignPhoneNumber,
  adminDeleteMenuItem,
  adminDeleteMenuSection,
  adminDeleteRestaurant,
  adminReleasePhoneNumber,
  adminRemoveRestaurantRole,
  adminSaveDeliveryAreas,
  adminSaveMenuItem,
  adminSaveMenuSection,
  adminSaveOpeningHours,
  adminSetRestaurantRole,
  adminUpdateMenuItemAvailability,
  adminUpdateRestaurant,
  getAdminAccess,
  getAdminRestaurantDetail,
  listAdminRestaurants,
  listAdminTwilioInventory,
  listAdminUsers,
} from "@/lib/admin.functions";
import {
  adminSetRestaurantCallQuality,
  adminSetRestaurantPackage,
} from "@/lib/admin-billing.functions";
import { CALL_QUALITIES, CALL_QUALITY_LABELS, type CallQuality } from "@/lib/call-quality";
import { adminCan } from "@/lib/admin";
import type { SubscriptionPlanId } from "@/lib/subscription-rules";
import { AUSTRALIAN_STATES, DAYS, STATE_TIMEZONES, formatAud, formatDateTime } from "@/lib/format";
import { formatAuNumber } from "@/lib/phone-rules";
import type { ParsedGooglePlace } from "@/lib/places";

export const Route = createFileRoute("/_authenticated/platform/restaurants_/$restaurantId")({
  head: () => ({
    meta: [
      { title: "Restaurant administration | 3onShift" },
      {
        name: "description",
        content: "Manage a restaurant profile, menu, opening hours and team access.",
      },
      { property: "og:title", content: "Restaurant administration | 3onShift" },
      {
        property: "og:description",
        content: "Manage a restaurant profile, menu, opening hours and team access.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminRestaurantDetailPage,
});

function AdminRestaurantDetailPage() {
  const { restaurantId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ["admin-restaurant", restaurantId],
    queryFn: () => getAdminRestaurantDetail({ data: { restaurantId } }),
  });
  const pageAccess = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => getAdminAccess(),
    staleTime: 60_000,
  });
  const allRestaurants = useQuery({
    queryKey: ["admin-restaurants"],
    queryFn: () => listAdminRestaurants(),
    staleTime: 60_000,
  });

  const reload = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-restaurant", restaurantId] }),
      queryClient.invalidateQueries({ queryKey: ["admin-restaurants"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-history"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-restaurant-extras", restaurantId] }),
    ]);
  };

  if (detailQuery.isLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoaderCircle className="size-7 animate-spin text-primary" />
      </div>
    );
  }
  if (detailQuery.error || !detailQuery.data) {
    return (
      <div className="space-y-4">
        <Link
          to="/platform/restaurants"
          className="inline-flex items-center gap-2 text-sm underline"
        >
          <ArrowLeft className="size-4" /> Back to restaurants
        </Link>
        <div className="rounded-2xl border bg-card p-6 text-sm text-destructive">
          {detailQuery.error instanceof Error ? detailQuery.error.message : "Restaurant not found"}
        </div>
      </div>
    );
  }

  const data = detailQuery.data;
  const r = data.restaurant;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/platform/restaurants"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> All restaurants
          </Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{r.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[r.suburb, r.state, r.postcode].filter(Boolean).join(" ") || "No address"} ·{" "}
            {r.phone_number ? formatAuNumber(r.phone_number) : "No AI phone"} ·{" "}
            {r.is_live ? "Live" : "Setup"} {r.ai_paused ? "(AI paused)" : ""}
          </p>
        </div>
      </div>

      <AdminRestaurantHealth restaurantId={r.id} />

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="h-auto flex-wrap justify-start rounded-xl bg-muted p-1">
          <TabsTrigger value="overview">Overview & Status</TabsTrigger>
          <TabsTrigger value="details">Details & Hours</TabsTrigger>
          <TabsTrigger value="rules">Rules & Voice</TabsTrigger>
          <TabsTrigger value="training">AI training</TabsTrigger>
          <TabsTrigger value="menu">Menu ({data.menu.items.length})</TabsTrigger>
          <TabsTrigger value="reservations">Reservations</TabsTrigger>
          <TabsTrigger value="phone">Phone</TabsTrigger>
          <TabsTrigger value="ghl">GoHighLevel</TabsTrigger>
          <TabsTrigger value="finance">Finance</TabsTrigger>
          <TabsTrigger value="team">Team ({data.team.length})</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="notes">Notes</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <OverviewTab
            restaurant={r}
            counts={{
              calls: data.calls.length,
              orders: data.orders.length,
              reservations: data.reservations.length,
              callbacks: data.callbacks.length,
            }}
            onUpdated={reload}
            onDeleted={() => void navigate({ to: "/platform/restaurants" })}
          />
        </TabsContent>

        <TabsContent value="details">
          <DetailsAndHoursTab
            key={r.updated_at}
            restaurant={r}
            openingHours={data.openingHours}
            onSaved={reload}
          />
        </TabsContent>

        <TabsContent value="rules">
          <RulesAndVoiceTab
            key={r.updated_at}
            restaurant={r}
            deliveryAreas={data.deliveryAreas}
            onSaved={reload}
          />
        </TabsContent>
        <TabsContent value="training">
          <AdminAiTraining key={r.updated_at} restaurantId={r.id} instructions={r.agent_prompt}
            answers={Array.isArray(r.common_questions) ? r.common_questions.flatMap((entry) =>
              entry && typeof entry === "object" && !Array.isArray(entry) && typeof entry["question"] === "string" && typeof entry["answer"] === "string"
                ? [{ question: entry["question"], answer: entry["answer"] }] : []) : []}
            onSaved={reload} />
        </TabsContent>

        <TabsContent value="menu" className="space-y-4">
          <AdminMenuTools
            restaurantId={r.id}
            restaurantName={r.name}
            menu={data.menu}
            others={(allRestaurants.data ?? [])
              .filter((row) => row.id !== r.id && row.menuCount > 0)
              .map((row) => ({ id: row.id, name: row.name }))}
          />
          <AdminMenuTab restaurantId={r.id} menu={data.menu} onChanged={reload} />
        </TabsContent>

        <TabsContent value="reservations">
          <AdminReservationsTab key={r.updated_at} restaurantId={r.id} restaurant={r} />
        </TabsContent>

        <TabsContent value="finance">
          <AdminPayoutTab
            restaurantId={r.id}
            canSeeFinance={adminCan(pageAccess.data?.level ?? "support", "finance")}
          />
        </TabsContent>

        <TabsContent value="phone">
          <AdminPhoneTab
            restaurant={r}
            phoneSetup={data.phoneSetup}
            providerRecord={data.providerRecord}
            onChanged={reload}
          />
        </TabsContent>

        <TabsContent value="ghl">
          <GhlIntegrationPanel restaurantId={r.id} />
        </TabsContent>

        <TabsContent value="team">
          <AdminTeamTab restaurantId={r.id} team={data.team} onChanged={reload} />
        </TabsContent>

        <TabsContent value="activity" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-sm">
            <span className="text-muted-foreground">
              The latest 25 of each kind are shown here.
            </span>
            <Button asChild variant="outline" size="sm">
              <Link to="/platform/activity" search={{ restaurant: r.id }}>
                Search full history
              </Link>
            </Button>
          </div>
          <AdminRestaurantActivityTab
            calls={data.calls}
            orders={data.orders}
            reservations={data.reservations}
            callbacks={data.callbacks}
            timezone={r.timezone}
          />
        </TabsContent>

        <TabsContent value="notes">
          <div className="rounded-2xl border bg-card p-6">
            <AdminNotes targetType="restaurant" targetId={r.id} />
          </div>
        </TabsContent>

        <TabsContent value="history">
          <AdminHistoryList filters={{ restaurantId: r.id }} showRestaurant={false} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

type DetailData = Awaited<ReturnType<typeof getAdminRestaurantDetail>>;

function OverviewTab({
  restaurant,
  counts,
  onUpdated,
  onDeleted,
}: {
  restaurant: DetailData["restaurant"];
  counts: { calls: number; orders: number; reservations: number; callbacks: number };
  onUpdated: () => Promise<void>;
  onDeleted: () => void;
}) {
  const [step, setStep] = useState(restaurant.onboarding_step);
  const [confirmName, setConfirmName] = useState("");
  const access = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => getAdminAccess(),
    staleTime: 60_000,
  });
  const level = access.data?.level ?? "support";
  const canDelete = adminCan(level, "delete_restaurant");
  const canManagePackages = adminCan(level, "platform_settings");

  const packageMutation = useMutation({
    mutationFn: (packageId: SubscriptionPlanId | null) =>
      adminSetRestaurantPackage({ data: { restaurantId: restaurant.id, packageId } }),
    onSuccess: async (res) => {
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      await onUpdated();
      toast.success("Package updated");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update package"),
  });

  const callQualityMutation = useMutation({
    mutationFn: (callQuality: CallQuality) =>
      adminSetRestaurantCallQuality({ data: { restaurantId: restaurant.id, callQuality } }),
    onSuccess: async (res) => {
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      await onUpdated();
      toast.success("Call quality updated");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not update call quality"),
  });

  const patchMutation = useMutation({
    mutationFn: (patch: { is_live?: boolean; ai_paused?: boolean; onboarding_step?: number }) =>
      adminUpdateRestaurant({ data: { restaurantId: restaurant.id, ...patch } }),
    onSuccess: async () => {
      await onUpdated();
      toast.success("Status updated");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update"),
  });

  const deleteMutation = useMutation({
    mutationFn: () => adminDeleteRestaurant({ data: { restaurantId: restaurant.id, confirmName } }),
    onSuccess: () => {
      toast.success("Restaurant deleted");
      onDeleted();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not delete"),
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Recent calls", counts.calls],
          ["Recent orders", counts.orders],
          ["Reservations", counts.reservations],
          ["Callbacks", counts.callbacks],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-2xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold">{val}</p>
          </div>
        ))}
      </div>

      <section className="space-y-4 rounded-2xl border bg-card p-6">
        <h2 className="text-lg font-semibold">Operational controls</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex items-center justify-between rounded-xl border p-4 text-sm font-medium">
            <span>Live status (`is_live`)</span>
            <Switch
              checked={restaurant.is_live}
              disabled={patchMutation.isPending}
              onCheckedChange={(checked) => patchMutation.mutate({ is_live: checked })}
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border p-4 text-sm font-medium">
            <span>AI paused (`ai_paused`)</span>
            <Switch
              checked={restaurant.ai_paused}
              disabled={patchMutation.isPending}
              onCheckedChange={(checked) => patchMutation.mutate({ ai_paused: checked })}
            />
          </label>
          <div className="flex items-center justify-between gap-3 rounded-xl border p-4 text-sm">
            <Label htmlFor="admin-step-select">Onboarding step</Label>
            <select
              id="admin-step-select"
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={step}
              onChange={(e) => {
                const next = Number(e.target.value);
                setStep(next);
                patchMutation.mutate({ onboarding_step: next });
              }}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n >= 5 ? "Completed" : `Step ${n}`}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border p-4 text-sm sm:col-span-3">
            <div>
              <Label htmlFor="admin-package-select">Assigned package</Label>
              <p className="text-xs text-muted-foreground">
                Controls access to website widget (Growth) and table bookings (Complete).
              </p>
            </div>
            <select
              id="admin-package-select"
              className="h-9 rounded-md border bg-background px-2.5 text-sm"
              disabled={!canManagePackages || packageMutation.isPending}
              value={restaurant.package ?? ""}
              onChange={(e) => {
                const next = e.target.value ? (e.target.value as SubscriptionPlanId) : null;
                packageMutation.mutate(next);
              }}
            >
              <option value="">Not assigned (transition)</option>
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="complete">Complete</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border p-4 text-sm sm:col-span-3">
            <div>
              <Label htmlFor="admin-call-quality-select">Call quality</Label>
              <p className="text-xs text-muted-foreground">
                Phone and Website Talk answers use GPT-5.4 mini. Premium keeps the Google phone voice;
                Economy uses Polly where available. GPT Live (test) sends phone calls through the phone
                bridge once it is set up, and otherwise behaves like Premium. Website Talk speech and
                text chat are unchanged. Applies to the next call.
              </p>
            </div>
            <select
              id="admin-call-quality-select"
              className="h-9 rounded-md border bg-background px-2.5 text-sm"
              disabled={!canManagePackages || callQualityMutation.isPending}
              value={restaurant.call_quality}
              onChange={(e) => callQualityMutation.mutate(e.target.value as CallQuality)}
            >
              {CALL_QUALITIES.map((q) => (
                <option key={q} value={q}>
                  {CALL_QUALITY_LABELS[q]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {canDelete && (
        <section className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
          <h2 className="text-base font-semibold text-destructive">Danger zone</h2>
          <p className="text-xs text-muted-foreground">
            Deleting a restaurant permanently removes its menu, orders, reservations, and releases
            any assigned phone number back to the pool. Type <strong>{restaurant.name}</strong> to
            confirm.
          </p>
          <div className="flex flex-wrap gap-2">
            <Input
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={restaurant.name}
              className="max-w-xs bg-background"
            />
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending || confirmName.trim() !== restaurant.name.trim()}
              onClick={() => deleteMutation.mutate()}
            >
              {deleteMutation.isPending && <LoaderCircle className="animate-spin" />}
              Delete restaurant
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function DetailsAndHoursTab({
  restaurant,
  openingHours,
  onSaved,
}: {
  restaurant: DetailData["restaurant"];
  openingHours: DetailData["openingHours"];
  onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState({
    name: restaurant.name,
    phone: restaurant.phone,
    notification_email: restaurant.notification_email,
    address_line1: restaurant.address_line1,
    suburb: restaurant.suburb,
    state: restaurant.state as (typeof AUSTRALIAN_STATES)[number],
    postcode: restaurant.postcode,
    cuisine_type: restaurant.cuisine_type,
    description: restaurant.description,
    pickup_enabled: restaurant.pickup_enabled,
    delivery_enabled: restaurant.delivery_enabled,
    reservations_enabled: restaurant.reservations_enabled,
  });

  const [hours, setHours] = useState(() =>
    DAYS.map((_, day) => {
      const existing = openingHours.find((h) => h.day_of_week === day);
      return existing
        ? {
            day_of_week: day,
            is_closed: existing.is_closed,
            open_time: existing.open_time?.slice(0, 5) ?? null,
            close_time: existing.close_time?.slice(0, 5) ?? null,
            second_open_time: existing.second_open_time?.slice(0, 5) ?? null,
            second_close_time: existing.second_close_time?.slice(0, 5) ?? null,
          }
        : {
            day_of_week: day,
            is_closed: false,
            open_time: "11:30",
            close_time: "21:00",
            second_open_time: null,
            second_close_time: null,
          };
    }),
  );

  const saveDetails = useMutation({
    mutationFn: () =>
      adminUpdateRestaurant({
        data: {
          restaurantId: restaurant.id,
          ...form,
          timezone: STATE_TIMEZONES[form.state] ?? "Australia/Melbourne",
        },
      }),
    onSuccess: async () => {
      await onSaved();
      toast.success("Details saved");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save details"),
  });

  const saveHours = useMutation({
    mutationFn: () => adminSaveOpeningHours({ data: { restaurantId: restaurant.id, hours } }),
    onSuccess: async () => {
      await onSaved();
      toast.success("Opening hours saved");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save hours"),
  });

  async function applyPlace(place: ParsedGooglePlace) {
    setForm((current) => ({
      ...current,
      name: place.name || current.name,
      phone: place.phone || current.phone,
      address_line1: place.address_line1 || current.address_line1,
      suburb: place.suburb || current.suburb,
      state: place.state,
      postcode: place.postcode || current.postcode,
      cuisine_type: place.cuisine_type || current.cuisine_type,
      description: place.description || current.description,
      pickup_enabled: place.pickup_enabled,
      delivery_enabled: place.delivery_enabled,
      reservations_enabled: place.reservations_enabled,
    }));
    if (place.opening_hours?.length === 7) {
      setHours(place.opening_hours);
    }
    toast.success("Loaded Google Maps fields — click Save to apply");
  }

  return (
    <div className="space-y-8 rounded-2xl border bg-card p-6">
      <div className="rounded-xl border bg-muted/30 p-4">
        <Label className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <MapPin className="size-4 text-primary" /> Auto-fill from Google Maps
        </Label>
        <GooglePlaceSearch onSelect={applyPlace} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveDetails.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Restaurant name</Label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Phone</Label>
            <Input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Notification email</Label>
            <Input
              required
              type="email"
              value={form.notification_email}
              onChange={(e) => setForm({ ...form, notification_email: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Cuisine</Label>
            <Input
              value={form.cuisine_type}
              onChange={(e) => setForm({ ...form, cuisine_type: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Street address</Label>
            <Input
              value={form.address_line1}
              onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Suburb</Label>
            <Input
              value={form.suburb}
              onChange={(e) => setForm({ ...form, suburb: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>State</Label>
            <select
              className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
              value={form.state}
              onChange={(e) =>
                setForm({ ...form, state: e.target.value as (typeof AUSTRALIAN_STATES)[number] })
              }
            >
              {AUSTRALIAN_STATES.map((st) => (
                <option key={st}>{st}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Postcode</Label>
            <Input
              value={form.postcode}
              onChange={(e) => setForm({ ...form, postcode: e.target.value })}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ["pickup_enabled", "Pickup"],
              ["delivery_enabled", "Delivery"],
              ["reservations_enabled", "Reservations"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between rounded-xl border p-3 text-sm font-medium"
            >
              {label}
              <Switch checked={form[key]} onCheckedChange={(v) => setForm({ ...form, [key]: v })} />
            </label>
          ))}
        </div>
        <Button type="submit" disabled={saveDetails.isPending}>
          {saveDetails.isPending && <LoaderCircle className="animate-spin" />} Save restaurant
          details
        </Button>
      </form>

      <div className="border-t pt-6">
        <h3 className="mb-4 text-base font-semibold">Opening hours</h3>
        <div className="divide-y rounded-xl border">
          {hours.map((row) => (
            <div
              key={row.day_of_week}
              className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
            >
              <span className="w-28 font-medium">{DAYS[row.day_of_week]}</span>
              <label className="flex items-center gap-2 text-xs">
                <Switch
                  checked={!row.is_closed}
                  onCheckedChange={(open) =>
                    setHours((cur) =>
                      cur.map((h) =>
                        h.day_of_week === row.day_of_week ? { ...h, is_closed: !open } : h,
                      ),
                    )
                  }
                />
                {row.is_closed ? "Closed" : "Open"}
              </label>
              {!row.is_closed && (
                <div className="flex items-center gap-2">
                  <Input
                    type="time"
                    value={row.open_time ?? ""}
                    onChange={(e) =>
                      setHours((cur) =>
                        cur.map((h) =>
                          h.day_of_week === row.day_of_week
                            ? { ...h, open_time: e.target.value || null }
                            : h,
                        ),
                      )
                    }
                    className="w-32"
                  />
                  <span className="text-xs text-muted-foreground">to</span>
                  <Input
                    type="time"
                    value={row.close_time ?? ""}
                    onChange={(e) =>
                      setHours((cur) =>
                        cur.map((h) =>
                          h.day_of_week === row.day_of_week
                            ? { ...h, close_time: e.target.value || null }
                            : h,
                        ),
                      )
                    }
                    className="w-32"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
        <Button
          type="button"
          className="mt-4"
          disabled={saveHours.isPending}
          onClick={() => saveHours.mutate()}
        >
          {saveHours.isPending && <LoaderCircle className="animate-spin" />} Save opening hours
        </Button>
      </div>
    </div>
  );
}

function RulesAndVoiceTab({
  restaurant,
  deliveryAreas,
  onSaved,
}: {
  restaurant: DetailData["restaurant"];
  deliveryAreas: DetailData["deliveryAreas"];
  onSaved: () => Promise<void>;
}) {
  const [areasText, setAreasText] = useState(
    deliveryAreas.map((a) => `${a.postcode}${a.suburb ? ` ${a.suburb}` : ""}`).join("\n"),
  );
  const [form, setForm] = useState({
    pickup_preparation_minutes: restaurant.pickup_preparation_minutes,
    pickup_notice_minutes: restaurant.pickup_notice_minutes,
    scheduled_pickup: restaurant.scheduled_pickup,
    delivery_minimum: (restaurant.delivery_minimum_cents / 100).toFixed(2),
    delivery_fee: (restaurant.delivery_fee_cents / 100).toFixed(2),
    delivery_eta_minutes: restaurant.delivery_eta_minutes,
    reservations_enabled: restaurant.reservations_enabled,
    reservation_max_party_size: restaurant.reservation_max_party_size,
    reservation_slot_minutes: restaurant.reservation_slot_minutes,
    reservation_capacity: restaurant.reservation_capacity,
    reservation_advance_days: restaurant.reservation_advance_days,
    receptionist_name: restaurant.receptionist_name,
    voice: restaurant.voice || "quartz",
    greeting: restaurant.greeting,
    transfer_phone: restaurant.transfer_phone,
    allergen_policy: restaurant.allergen_policy,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsedAreas = areasText
        .split(/\n|,/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [postcode, ...suburb] = line.split(/\s+/);
          return { postcode: postcode ?? "", suburb: suburb.join(" ") };
        });

      await adminUpdateRestaurant({
        data: {
          restaurantId: restaurant.id,
          pickup_preparation_minutes: form.pickup_preparation_minutes,
          pickup_notice_minutes: form.pickup_notice_minutes,
          scheduled_pickup: form.scheduled_pickup,
          delivery_minimum_cents: Math.round(Number(form.delivery_minimum) * 100),
          delivery_fee_cents: Math.round(Number(form.delivery_fee) * 100),
          delivery_eta_minutes: form.delivery_eta_minutes,
          reservations_enabled: form.reservations_enabled,
          reservation_max_party_size: form.reservation_max_party_size,
          reservation_slot_minutes: form.reservation_slot_minutes,
          reservation_capacity: form.reservation_capacity,
          reservation_advance_days: form.reservation_advance_days,
          receptionist_name: form.receptionist_name,
          voice: form.voice,
          greeting: form.greeting,
          transfer_phone: form.transfer_phone,
          allergen_policy: form.allergen_policy,
        },
      });
      await adminSaveDeliveryAreas({ data: { restaurantId: restaurant.id, areas: parsedAreas } });
    },
    onSuccess: async () => {
      await onSaved();
      toast.success("Rules & voice settings saved");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save rules"),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        saveMutation.mutate();
      }}
      className="space-y-6 rounded-2xl border bg-card p-6"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Pickup prep (mins)</Label>
          <Input
            type="number"
            value={form.pickup_preparation_minutes}
            onChange={(e) =>
              setForm({ ...form, pickup_preparation_minutes: Number(e.target.value) })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label>Delivery min (AUD)</Label>
          <Input
            type="number"
            step="0.01"
            value={form.delivery_minimum}
            onChange={(e) => setForm({ ...form, delivery_minimum: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Delivery fee (AUD)</Label>
          <Input
            type="number"
            step="0.01"
            value={form.delivery_fee}
            onChange={(e) => setForm({ ...form, delivery_fee: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Delivery ETA (mins)</Label>
          <Input
            type="number"
            value={form.delivery_eta_minutes}
            onChange={(e) => setForm({ ...form, delivery_eta_minutes: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Max party size</Label>
          <Input
            type="number"
            value={form.reservation_max_party_size}
            onChange={(e) =>
              setForm({ ...form, reservation_max_party_size: Number(e.target.value) })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label>Slot capacity (guests)</Label>
          <Input
            type="number"
            value={form.reservation_capacity}
            onChange={(e) => setForm({ ...form, reservation_capacity: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Duration / interval (mins)</Label>
          <Input
            type="number"
            min={15}
            step={15}
            value={form.reservation_slot_minutes}
            onChange={(e) => setForm({ ...form, reservation_slot_minutes: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Advance booking (days)</Label>
          <Input
            type="number"
            min={1}
            max={365}
            value={form.reservation_advance_days}
            onChange={(e) => setForm({ ...form, reservation_advance_days: Number(e.target.value) })}
          />
        </div>
        <label className="flex items-center justify-between rounded-xl border bg-muted/30 px-3 py-2 text-sm font-medium sm:col-span-2">
          <span>Reservations enabled</span>
          <input
            type="checkbox"
            checked={form.reservations_enabled}
            onChange={(e) => setForm({ ...form, reservations_enabled: e.target.checked })}
            className="size-4 accent-primary"
          />
        </label>
      </div>

      <div className="space-y-1.5">
        <Label>Delivery postcodes and suburbs (one per line)</Label>
        <Textarea rows={3} value={areasText} onChange={(e) => setAreasText(e.target.value)} />
      </div>

      <div className="grid gap-4 border-t pt-6 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Receptionist name</Label>
          <Input
            value={form.receptionist_name}
            onChange={(e) => setForm({ ...form, receptionist_name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Staff handover phone</Label>
          <Input
            value={form.transfer_phone}
            onChange={(e) => setForm({ ...form, transfer_phone: e.target.value })}
          />
        </div>
      </div>
      <VoiceAccentFields
        value={form.voice}
        onChange={(nextVoice) => setForm({ ...form, voice: nextVoice })}
        greeting={form.greeting}
        receptionistName={form.receptionist_name}
        restaurantName={restaurant.name}
      />
      <div className="space-y-1.5">
        <Label>Greeting</Label>
        <Textarea
          rows={2}
          value={form.greeting}
          onChange={(e) => setForm({ ...form, greeting: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label>Allergy policy</Label>
        <Textarea
          rows={2}
          value={form.allergen_policy}
          onChange={(e) => setForm({ ...form, allergen_policy: e.target.value })}
        />
      </div>

      <Button type="submit" disabled={saveMutation.isPending}>
        {saveMutation.isPending && <LoaderCircle className="animate-spin" />} Save rules & voice
      </Button>
    </form>
  );
}

function AdminMenuTab({
  restaurantId,
  menu,
  onChanged,
}: {
  restaurantId: string;
  menu: DetailData["menu"];
  onChanged: () => Promise<void>;
}) {
  const [sectionName, setSectionName] = useState("");
  const [newItemName, setNewItemName] = useState("");
  const [newItemPrice, setNewItemPrice] = useState("");
  const [newItemSection, setNewItemSection] = useState(menu.sections[0]?.id ?? "");

  async function addSection(e: FormEvent) {
    e.preventDefault();
    if (!sectionName.trim()) return;
    await adminSaveMenuSection({
      data: { restaurantId, name: sectionName, position: menu.sections.length },
    });
    setSectionName("");
    await onChanged();
    toast.success("Section added");
  }

  async function addItem(e: FormEvent) {
    e.preventDefault();
    const targetSection = newItemSection || menu.sections[0]?.id;
    if (!targetSection || !newItemName.trim()) return;
    await adminSaveMenuItem({
      data: {
        restaurantId,
        sectionId: targetSection,
        name: newItemName,
        description: "",
        priceCents: Math.round(Number(newItemPrice || 0) * 100),
        available: true,
        soldOut: false,
        dietaryLabels: [],
        allergenNotes: "",
        position: menu.items.length,
      },
    });
    setNewItemName("");
    setNewItemPrice("");
    await onChanged();
    toast.success("Item added");
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 rounded-2xl border bg-card p-5 lg:grid-cols-2">
        <form onSubmit={addSection} className="flex items-end gap-2">
          <div className="flex-1 space-y-1.5">
            <Label>Add section</Label>
            <Input
              value={sectionName}
              onChange={(e) => setSectionName(e.target.value)}
              placeholder="e.g. Mains"
            />
          </div>
          <Button type="submit" variant="secondary">
            <Plus /> Section
          </Button>
        </form>
        {menu.sections.length > 0 && (
          <form onSubmit={addItem} className="flex flex-wrap items-end gap-2">
            <div className="space-y-1.5">
              <Label>Section</Label>
              <select
                className="flex h-10 rounded-md border bg-background px-2 text-sm"
                value={newItemSection || menu.sections[0]?.id}
                onChange={(e) => setNewItemSection(e.target.value)}
              >
                {menu.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-36 flex-1 space-y-1.5">
              <Label>Item name</Label>
              <Input
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Margherita"
              />
            </div>
            <div className="w-24 space-y-1.5">
              <Label>Price</Label>
              <Input
                type="number"
                step="0.01"
                value={newItemPrice}
                onChange={(e) => setNewItemPrice(e.target.value)}
                placeholder="22.00"
              />
            </div>
            <Button type="submit">
              <Plus /> Add
            </Button>
          </form>
        )}
      </div>

      {menu.sections.map((sec) => {
        const secItems = menu.items.filter((i) => i.section_id === sec.id);
        return (
          <div key={sec.id} className="overflow-hidden rounded-2xl border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h3 className="font-semibold">
                {sec.name} ({secItems.length})
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={async () => {
                  if (!window.confirm(`Delete section ${sec.name}?`)) return;
                  await adminDeleteMenuSection({ data: { id: sec.id, restaurantId } });
                  await onChanged();
                }}
              >
                <Trash2 className="size-4 text-destructive" />
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="w-28">Price</TableHead>
                  <TableHead className="w-40">Availability</TableHead>
                  <TableHead className="w-20 text-right">Delete</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {secItems.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <span className="font-medium">{item.name}</span>
                      {item.description && (
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                      )}
                    </TableCell>
                    <TableCell className="font-semibold text-primary">
                      {formatAud(item.price_cents)}
                    </TableCell>
                    <TableCell>
                      <label className="flex items-center gap-2 text-xs">
                        <Switch
                          checked={item.available}
                          onCheckedChange={async (checked) => {
                            await adminUpdateMenuItemAvailability({
                              data: { id: item.id, restaurantId, available: checked },
                            });
                            await onChanged();
                          }}
                        />
                        {item.available ? "Available" : "Not available"}
                      </label>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={async () => {
                          await adminDeleteMenuItem({ data: { id: item.id, restaurantId } });
                          await onChanged();
                        }}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        );
      })}
    </div>
  );
}

function AdminPhoneTab({
  restaurant,
  phoneSetup,
  onChanged,
}: {
  restaurant: DetailData["restaurant"];
  phoneSetup: DetailData["phoneSetup"];
  providerRecord: DetailData["providerRecord"];
  onChanged: () => Promise<void>;
}) {
  const inventoryQuery = useQuery({
    queryKey: ["admin-twilio-inventory"],
    queryFn: () => listAdminTwilioInventory(),
  });
  const [selectedNumber, setSelectedNumber] = useState("");
  const [confirmRelease, setConfirmRelease] = useState(false);

  const assignMutation = useMutation({
    mutationFn: () =>
      adminAssignPhoneNumber({
        data: { restaurantId: restaurant.id, phoneNumber: selectedNumber },
      }),
    onSuccess: async () => {
      setSelectedNumber("");
      await onChanged();
      await inventoryQuery.refetch();
      toast.success("Phone number assigned");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not assign number"),
  });

  const releaseMutation = useMutation({
    mutationFn: () => adminReleasePhoneNumber({ data: { restaurantId: restaurant.id } }),
    onSuccess: async () => {
      setConfirmRelease(false);
      await onChanged();
      await inventoryQuery.refetch();
      toast.success("Phone number released");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not release"),
  });

  const freeNumbers = (inventoryQuery.data?.numbers ?? []).filter((n) => !n.assignedRestaurantId);

  return (
    <div className="space-y-6 rounded-2xl border bg-card p-6 text-sm">
      <div>
        <h3 className="text-base font-semibold">Assigned AI phone number</h3>
        {restaurant.phone_number ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
            <div>
              <p className="text-lg font-semibold">{formatAuNumber(restaurant.phone_number)}</p>
              <p className="text-xs text-muted-foreground">
                Choice: {phoneSetup?.number_choice ?? "keep"} · Existing:{" "}
                {phoneSetup?.existing_number || restaurant.phone || "—"}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={releaseMutation.isPending}
              onClick={() => setConfirmRelease(true)}
            >
              Release number
            </Button>
            <TypedConfirmDialog
              open={confirmRelease}
              onOpenChange={setConfirmRelease}
              title="Release this AI number"
              description={`Calls to ${formatAuNumber(restaurant.phone_number)} will stop reaching ${restaurant.name} straight away.`}
              confirmText={restaurant.name}
              actionLabel="Release number"
              pending={releaseMutation.isPending}
              onConfirm={() => releaseMutation.mutate()}
            />
          </div>
        ) : (
          <p className="mt-2 text-muted-foreground">No AI phone number assigned yet.</p>
        )}
      </div>

      <div className="border-t pt-5">
        <h3 className="text-base font-semibold">Assign available Twilio number</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <select
            aria-label="Available Twilio numbers"
            className="h-10 min-w-60 rounded-md border bg-background px-3 text-sm"
            value={selectedNumber}
            onChange={(e) => setSelectedNumber(e.target.value)}
          >
            <option value="">Choose free number…</option>
            {freeNumbers.map((n) => (
              <option key={n.sid} value={n.phoneNumber}>
                {formatAuNumber(n.phoneNumber)}
              </option>
            ))}
          </select>
          <Button
            type="button"
            disabled={!selectedNumber || assignMutation.isPending}
            onClick={() => assignMutation.mutate()}
          >
            {assignMutation.isPending && <LoaderCircle className="animate-spin" />}
            Assign &amp; configure webhook
          </Button>
        </div>
      </div>
    </div>
  );
}

function AdminTeamTab({
  restaurantId,
  team,
  onChanged,
}: {
  restaurantId: string;
  team: DetailData["team"];
  onChanged: () => Promise<void>;
}) {
  const usersQuery = useQuery({ queryKey: ["admin-users"], queryFn: () => listAdminUsers() });
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<"owner" | "staff">("staff");

  const setRoleMutation = useMutation({
    mutationFn: (payload: { userId: string; role: "owner" | "staff" }) =>
      adminSetRestaurantRole({ data: { restaurantId, ...payload } }),
    onSuccess: async () => {
      setUserId("");
      await onChanged();
      toast.success("Team updated");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update team"),
  });

  const removeMutation = useMutation({
    mutationFn: (targetUserId: string) =>
      adminRemoveRestaurantRole({ data: { restaurantId, userId: targetUserId } }),
    onSuccess: async () => {
      await onChanged();
      toast.success("Member removed");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not remove"),
  });

  return (
    <div className="space-y-6 rounded-2xl border bg-card p-6">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-60 flex-1 space-y-1.5">
          <Label>Add user to restaurant</Label>
          <select
            className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">Select user…</option>
            {(usersQuery.data?.users ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.displayName ? `${u.displayName} (${u.email})` : u.email}
              </option>
            ))}
          </select>
        </div>
        <select
          aria-label="Role"
          className="h-10 rounded-md border bg-background px-3 text-sm"
          value={role}
          onChange={(e) => setRole(e.target.value === "owner" ? "owner" : "staff")}
        >
          <option value="owner">Owner</option>
          <option value="staff">Staff</option>
        </select>
        <Button
          type="button"
          disabled={!userId || setRoleMutation.isPending}
          onClick={() => setRoleMutation.mutate({ userId, role })}
        >
          <UserPlus /> Add
        </Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>User</TableHead>
            <TableHead>Role</TableHead>
            <TableHead className="text-right">Remove</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {team.map((member) => (
            <TableRow key={member.id}>
              <TableCell>
                <p className="font-medium">{member.displayName || member.email}</p>
                <p className="text-xs text-muted-foreground">{member.email}</p>
              </TableCell>
              <TableCell>
                <select
                  aria-label={`Role for ${member.email}`}
                  className="h-8 rounded-md border bg-background px-2 text-xs"
                  value={member.role}
                  onChange={(e) =>
                    setRoleMutation.mutate({
                      userId: member.user_id,
                      role: e.target.value === "owner" ? "owner" : "staff",
                    })
                  }
                >
                  <option value="owner">owner</option>
                  <option value="staff">staff</option>
                </select>
              </TableCell>
              <TableCell className="text-right">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeMutation.mutate(member.user_id)}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function AdminRestaurantActivityTab({
  calls,
  orders,
  reservations,
  callbacks,
  timezone,
}: {
  calls: DetailData["calls"];
  orders: DetailData["orders"];
  reservations: DetailData["reservations"];
  callbacks: DetailData["callbacks"];
  timezone: string;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border bg-card p-5">
        <h3 className="font-semibold">Recent calls ({calls.length})</h3>
        <ul className="mt-3 divide-y text-sm">
          {calls.map((c) => (
            <li key={c.id} className="py-2.5">
              <div className="flex justify-between">
                <span className="font-medium">{c.customer_phone || c.access_source}</span>
                <span className="text-xs text-muted-foreground">{c.outcome}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(c.started_at, timezone)}
              </p>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border bg-card p-5">
        <h3 className="font-semibold">
          Recent orders ({orders.length}) · Reservations ({reservations.length}) · Callbacks (
          {callbacks.length})
        </h3>
        <ul className="mt-3 divide-y text-sm">
          {orders.map((o) => (
            <li key={o.id} className="flex justify-between py-2.5">
              <span>
                {o.customer_name} ({o.order_type})
              </span>
              <span className="font-semibold text-primary">
                {formatAud(o.total_cents)} · {o.status}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
