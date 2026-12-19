import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, KeyRound, LoaderCircle, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminProvisionRestaurantAccount,
  adminSetRestaurantPackage,
  getAdminPackages,
  saveAdminRegionalPlanPrices,
} from "@/lib/admin-billing.functions";
import type { ProvisionAccountResult } from "@/lib/admin-packages.server";
import { formatDate } from "@/lib/format";
import { formatRegionalPlanPrice, type RegionalAdminPriceRow } from "@/lib/regions";
import type { SubscriptionPlanId } from "@/lib/subscription-rules";
import { cn } from "@/lib/utils";

const PLAN_LABEL: Record<SubscriptionPlanId, string> = {
  starter: "Starter",
  growth: "Growth",
  complete: "Complete",
};

export const Route = createFileRoute("/_authenticated/platform/subscriptions")({
  head: () => ({
    meta: [
      { title: "Packages & pricing | 3onShift" },
      {
        name: "description",
        content: "Create restaurant accounts, assign packages, and edit website pricing by country.",
      },
      { property: "og:title", content: "Packages & pricing | 3onShift" },
      {
        property: "og:description",
        content: "Create restaurant accounts, assign packages, and edit website pricing by country.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPackagesPage,
});

type PackagesOverview = Awaited<ReturnType<typeof getAdminPackages>>;

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border bg-card p-5 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function AdminPackagesPage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["admin-packages"],
    queryFn: () => getAdminPackages(),
  });
  const reload = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-packages"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-restaurants"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-history"] }),
      queryClient.invalidateQueries({ queryKey: ["public-regional-plans"] }),
    ]);
  };

  const data = query.data;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
          Provisioning &amp; packages
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Packages &amp; website pricing</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create restaurant accounts with one-time login credentials, assign restaurant packages
          (managed outside 3onShift), and set public pricing per country. Guest order money and
          restaurant payouts remain on Finance.
        </p>
      </div>

      {query.isLoading && (
        <div className="flex justify-center py-20">
          <LoaderCircle className="size-7 animate-spin text-primary" />
        </div>
      )}
      {query.error && (
        <p className="rounded-2xl border bg-card p-6 text-sm text-destructive">
          {query.error instanceof Error ? query.error.message : "Could not load packages"}
        </p>
      )}
      {data && (
        <>
          <PackageSummary data={data} />
          <CreateRestaurantAccountCard data={data} onProvisioned={reload} />
          <RestaurantPackagesTable data={data} onChange={reload} />
          <CountryPlanPrices data={data} onChange={reload} />
        </>
      )}
    </div>
  );
}

function PackageSummary({ data }: { data: PackagesOverview }) {
  const cards: [string, string, string][] = [
    ["Total restaurants", String(data.summary.total), "All restaurant workspaces in 3onShift."],
    ["Starter", String(data.summary.byPlan.starter), "AI phone receptionist, orders & menu setup."],
    ["Growth", String(data.summary.byPlan.growth), "Starter plus Website Chat & Talk Widget."],
    [
      "Complete / Unassigned",
      `${data.summary.byPlan.complete} / ${data.summary.unassigned}`,
      `${data.summary.byPlan.complete} Complete · ${data.summary.unassigned} awaiting package assignment (transition access preserved).`,
    ],
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(([label, value, note]) => (
        <div key={label} className="rounded-2xl border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <p className="mt-2 text-3xl font-semibold">{value}</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{note}</p>
        </div>
      ))}
    </div>
  );
}

function CopyFieldButton({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        toast.success(`${label} copied`);
        window.setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      Copy {label.toLowerCase()}
    </Button>
  );
}

function CreateRestaurantAccountCard({
  data,
  onProvisioned,
}: {
  data: PackagesOverview;
  onProvisioned: () => Promise<unknown>;
}) {
  const provisionFn = useServerFn(adminProvisionRestaurantAccount);
  const [restaurantName, setRestaurantName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [notificationEmail, setNotificationEmail] = useState("");
  const [packageId, setPackageId] = useState<SubscriptionPlanId>("starter");
  const [createdResult, setCreatedResult] = useState<Extract<ProvisionAccountResult, { ok: true }> | null>(null);
  const [partialError, setPartialError] = useState<string | null>(null);

  const provision = useMutation({
    mutationFn: () =>
      provisionFn({
        data: {
          restaurantName,
          ownerName,
          ownerEmail,
          notificationEmail,
          packageId,
          origin: typeof window !== "undefined" ? window.location.origin : undefined,
        },
      }),
    onSuccess: async (res) => {
      if (!res.ok) {
        setPartialError(res.error);
        toast.error("Account provisioning needs attention");
        return;
      }
      setPartialError(null);
      setCreatedResult(res);
      setRestaurantName("");
      setOwnerName("");
      setOwnerEmail("");
      setNotificationEmail("");
      toast.success(
        res.existingAccount
          ? `Connected existing owner to ${res.restaurantName}`
          : `Created ${res.restaurantName} and one-time password`,
      );
      await onProvisioned();
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Could not create account";
      setPartialError(msg);
      toast.error(msg);
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    provision.mutate();
  }

  return (
    <Section
      title="Create restaurant account"
      hint="Create the owner login, restaurant workspace, and assigned package in one step. New accounts get a one-time temporary password (shown once) and must replace it on first sign-in. Existing emails keep their current password untouched."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="prov-rest-name">Restaurant name</Label>
            <Input
              id="prov-rest-name"
              required
              minLength={2}
              value={restaurantName}
              onChange={(e) => setRestaurantName(e.target.value)}
              placeholder="Fiori Cucina"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prov-owner-name">Owner name</Label>
            <Input
              id="prov-owner-name"
              required
              minLength={1}
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Alex Rossi"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prov-owner-email">Owner sign-in email</Label>
            <Input
              id="prov-owner-email"
              required
              type="email"
              value={ownerEmail}
              onChange={(e) => {
                setOwnerEmail(e.target.value);
                if (!notificationEmail) setNotificationEmail(e.target.value);
              }}
              placeholder="owner@restaurant.com.au"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prov-notif-email">Restaurant notification email</Label>
            <Input
              id="prov-notif-email"
              required
              type="email"
              value={notificationEmail}
              onChange={(e) => setNotificationEmail(e.target.value)}
              placeholder="orders@restaurant.com.au"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
            <Label>Package</Label>
            <div className="grid gap-2 sm:grid-cols-3">
              {data.plans.map((plan) => (
                <label
                  key={plan.id}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm transition-colors",
                    packageId === plan.id
                      ? "border-primary bg-primary/5 font-semibold"
                      : "hover:bg-muted/40",
                  )}
                >
                  <span>
                    <input
                      type="radio"
                      name="provision-package"
                      value={plan.id}
                      checked={packageId === plan.id}
                      onChange={() => setPackageId(plan.id)}
                      className="sr-only"
                    />
                    {plan.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    A${Math.round(plan.monthlyCents / 100)}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {partialError && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            {partialError}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={provision.isPending}>
            {provision.isPending ? <LoaderCircle className="animate-spin" /> : <Plus className="size-4" />}
            Create restaurant account
          </Button>
          <span className="text-xs text-muted-foreground">
            Passwords are never saved to database records or admin History.
          </span>
        </div>
      </form>

      {createdResult && (
        <div
          role="region"
          aria-label="One-time sign-in details"
          className="mt-6 space-y-4 rounded-2xl border border-primary/30 bg-primary/5 p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <KeyRound className="size-4" />
              </span>
              <div>
                <p className="font-semibold">
                  {createdResult.restaurantName} ({PLAN_LABEL[createdResult.packageId]}) ready
                </p>
                <p className="text-xs text-muted-foreground">
                  {createdResult.existingAccount
                    ? "Matched existing owner account. Their existing password was preserved untouched."
                    : "Temporary password shown ONCE below. Share privately; the owner must change it on first login."}
                </p>
              </div>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setCreatedResult(null)}>
              Done / clear view
            </Button>
          </div>

          <dl className="grid gap-3 rounded-xl border bg-background p-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Sign-in URL</dt>
              <dd className="mt-1 break-all font-mono text-xs">{createdResult.signInUrl}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Owner email</dt>
              <dd className="mt-1 break-all font-mono text-xs">{createdResult.ownerEmail}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Temporary password</dt>
              <dd className="mt-1 font-mono text-xs font-semibold">
                {createdResult.temporaryPassword ?? "Existing password kept"}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2">
            <CopyFieldButton label="Sign-in URL" value={createdResult.signInUrl} />
            <CopyFieldButton label="Email" value={createdResult.ownerEmail} />
            {createdResult.temporaryPassword && (
              <>
                <CopyFieldButton label="Password" value={createdResult.temporaryPassword} />
                <CopyFieldButton
                  label="Full message"
                  value={`3onShift sign-in details for ${createdResult.restaurantName}\nSign in: ${createdResult.signInUrl}\nEmail: ${createdResult.ownerEmail}\nTemporary password: ${createdResult.temporaryPassword}\n\nYou will be asked to choose a new password after signing in.`}
                />
              </>
            )}
          </div>
        </div>
      )}
    </Section>
  );
}

function RestaurantPackagesTable({
  data,
  onChange,
}: {
  data: PackagesOverview;
  onChange: () => Promise<unknown>;
}) {
  const [search, setSearch] = useState("");
  const [filterPkg, setFilterPkg] = useState<string>("all");
  const rows = data.restaurants.filter(
    (r) =>
      (filterPkg === "all" ||
        (filterPkg === "unassigned" ? !r.packageId : r.packageId === filterPkg)) &&
      `${r.name} ${r.ownerEmail} ${r.ownerName}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <Section
      title="Restaurant package assignments"
      hint="Changes take effect immediately across setup steps, owner settings, staff actions, phone receptionist, and website embeds. Unassigned venues keep existing working access until you assign a package."
    >
      <div className="flex flex-wrap gap-3">
        <Input
          aria-label="Search restaurants or owners"
          placeholder="Search restaurant or owner…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <select
          aria-label="Filter by package"
          value={filterPkg}
          onChange={(e) => setFilterPkg(e.target.value)}
          className="h-9 rounded-md border bg-background px-3 text-sm"
        >
          <option value="all">All restaurants</option>
          <option value="unassigned">Needs assignment</option>
          <option value="starter">Starter</option>
          <option value="growth">Growth</option>
          <option value="complete">Complete</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No restaurants match this filter.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-sm">
            <thead>
              <tr className="border-b text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-2 pr-4">Restaurant</th>
                <th className="py-2 pr-4">Owner</th>
                <th className="py-2 pr-4">Assigned package</th>
                <th className="py-2 pr-4">Setup step</th>
                <th className="py-2">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <PackageAssignmentRow
                  key={`${row.id}-${row.packageId ?? "none"}`}
                  row={row}
                  onChange={onChange}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function PackageAssignmentRow({
  row,
  onChange,
}: {
  row: PackagesOverview["restaurants"][number];
  onChange: () => Promise<unknown>;
}) {
  const saveFn = useServerFn(adminSetRestaurantPackage);
  const [selected, setSelected] = useState<string>(row.packageId ?? "");
  const dirty = (selected || null) !== (row.packageId ?? null);

  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          restaurantId: row.id,
          packageId: selected ? (selected as SubscriptionPlanId) : null,
        },
      }),
    onSuccess: async (res) => {
      if ("error" in res) toast.error(res.error);
      else {
        toast.success(`Package updated for ${row.name}`);
        await onChange();
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save package"),
  });

  return (
    <tr>
      <td className="py-3 pr-4 font-medium">
        <Link
          to="/platform/restaurants/$restaurantId"
          params={{ restaurantId: row.id }}
          className="hover:underline"
        >
          {row.name}
        </Link>
        {!row.packageId && (
          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning-foreground">
            Needs package
          </span>
        )}
      </td>
      <td className="py-3 pr-4 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">{row.ownerName || "Owner"}</p>
        <p>{row.ownerEmail || "No owner email"}</p>
      </td>
      <td className="py-3 pr-4">
        <div className="flex items-center gap-2">
          <select
            aria-label={`Package for ${row.name}`}
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="h-9 rounded-md border bg-background px-2.5 text-sm"
          >
            <option value="">Not assigned (transition)</option>
            <option value="starter">Starter (AI phone &amp; orders)</option>
            <option value="growth">Growth (Starter + website widget)</option>
            <option value="complete">Complete (Growth + table bookings)</option>
          </select>
          <Button
            type="button"
            size="sm"
            variant={dirty ? "default" : "outline"}
            disabled={!dirty || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? <LoaderCircle className="animate-spin" /> : "Save"}
          </Button>
        </div>
      </td>
      <td className="py-3 pr-4 text-xs text-muted-foreground">
        {row.onboardingStep >= 5 ? (
          <span className="inline-flex items-center gap-1 font-medium text-success">
            <ShieldCheck className="size-3.5" /> Complete
          </span>
        ) : (
          `Step ${row.onboardingStep} of 4`
        )}
      </td>
      <td className="py-3 text-xs text-muted-foreground">{formatDate(row.createdAt)}</td>
    </tr>
  );
}

function CountryPlanPrices({
  data,
  onChange,
}: {
  data: PackagesOverview;
  onChange: () => Promise<unknown>;
}) {
  return (
    <Section
      title="Website prices by country"
      hint="Set Starter, Growth, and Complete prices shown across each country landing page, /pricing, /book, /solutions, and SEO metadata — managed independently of Stripe."
    >
      {!data.regionalTableReady && (
        <div className="mb-4 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
          The <code className="font-mono text-xs">regional_plan_prices</code> table is not
          available yet. Default country prices are shown below.
        </div>
      )}
      <div className="space-y-4">
        {data.regionalPlans.map((row) => (
          <CountryPlanPricesRow
            key={`${row.regionCode}-${row.starterCents}-${row.growthCents}-${row.completeCents}-${row.taxLabel}`}
            row={row}
            tableReady={data.regionalTableReady}
            onChange={onChange}
          />
        ))}
      </div>
    </Section>
  );
}

function CountryPlanPricesRow({
  row,
  tableReady,
  onChange,
}: {
  row: RegionalAdminPriceRow;
  tableReady: boolean;
  onChange: () => Promise<unknown>;
}) {
  const saveFn = useServerFn(saveAdminRegionalPlanPrices);
  const queryClient = useQueryClient();
  const [starter, setStarter] = useState(() => (row.starterCents / 100).toString());
  const [growth, setGrowth] = useState(() => (row.growthCents / 100).toString());
  const [complete, setComplete] = useState(() => (row.completeCents / 100).toString());
  const [taxLabel, setTaxLabel] = useState(row.taxLabel);

  const toCents = (value: string) => Math.round(Number(value) * 100);
  const starterCents = toCents(starter);
  const growthCents = toCents(growth);
  const completeCents = toCents(complete);
  const dirty =
    starterCents !== row.starterCents ||
    growthCents !== row.growthCents ||
    completeCents !== row.completeCents ||
    taxLabel.trim() !== row.taxLabel;

  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          environment: "live",
          regionCode: row.regionCode,
          starterCents,
          growthCents,
          completeCents,
          taxLabel: taxLabel.trim(),
        },
      }),
    onSuccess: async (result) => {
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success(`Saved ${row.name} (${row.currency}) website prices`);
      await Promise.all([
        onChange(),
        queryClient.invalidateQueries({ queryKey: ["public-regional-plans"] }),
      ]);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save country prices"),
  });

  const previewStarter = Number.isInteger(starterCents) && starterCents > 0
    ? formatRegionalPlanPrice(starterCents, row.currencySymbol, row.currency).formatted
    : "—";

  return (
    <div className="rounded-xl border p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">
            {row.name}{" "}
            <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {row.currency} ({row.regionCode === "au" ? "root /" : `/${row.regionCode}`})
            </span>
          </p>
          <p className="text-xs text-muted-foreground">Preview Starter: {previewStarter}/mo</p>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={!dirty || save.isPending || !tableReady}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Saving..." : `Save ${row.shortLabel}`}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label htmlFor={`reg-${row.regionCode}-starter`} className="text-xs">
            Starter ({row.currencySymbol})
          </Label>
          <Input
            id={`reg-${row.regionCode}-starter`}
            type="number"
            min="1"
            step="any"
            value={starter}
            onChange={(e) => setStarter(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`reg-${row.regionCode}-growth`} className="text-xs">
            Growth ({row.currencySymbol})
          </Label>
          <Input
            id={`reg-${row.regionCode}-growth`}
            type="number"
            min="1"
            step="any"
            value={growth}
            onChange={(e) => setGrowth(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`reg-${row.regionCode}-complete`} className="text-xs">
            Complete ({row.currencySymbol})
          </Label>
          <Input
            id={`reg-${row.regionCode}-complete`}
            type="number"
            min="1"
            step="any"
            value={complete}
            onChange={(e) => setComplete(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`reg-${row.regionCode}-tax`} className="text-xs">
            Tax label
          </Label>
          <Input
            id={`reg-${row.regionCode}-tax`}
            maxLength={40}
            value={taxLabel}
            onChange={(e) => setTaxLabel(e.target.value)}
            placeholder="Ex GST"
          />
        </div>
      </div>
    </div>
  );
}
