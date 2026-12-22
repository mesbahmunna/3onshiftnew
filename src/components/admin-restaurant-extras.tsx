import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Download, LoaderCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PAYOUT_STATE_LABELS } from "@/lib/admin";
import { adminUpdateRestaurant } from "@/lib/admin.functions";
import {
  adminCopyMenu,
  adminRemoveSpecialDate,
  adminSaveSeatingArea,
  adminSaveSpecialDate,
  getAdminRestaurantExtras,
} from "@/lib/admin-restaurants.functions";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatMoneyTotals, formatStripeFeeBreakdown } from "@/lib/finance-rules";
import { getAdminRestaurantFinance } from "@/lib/finance.functions";
import { formatDateTime } from "@/lib/format";
import { paymentsEnvFromToken } from "@/lib/payout-rules";

const financeEnvironment =
  paymentsEnvFromToken(import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"]) ?? "sandbox";

type Extras = Awaited<ReturnType<typeof getAdminRestaurantExtras>>;

export function useRestaurantExtras(restaurantId: string) {
  return useQuery({
    queryKey: ["admin-restaurant-extras", restaurantId],
    queryFn: () => getAdminRestaurantExtras({ data: { restaurantId } }),
  });
}

function useReloadRestaurant(restaurantId: string) {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-restaurant-extras", restaurantId] }),
      queryClient.invalidateQueries({ queryKey: ["admin-restaurant", restaurantId] }),
      queryClient.invalidateQueries({ queryKey: ["admin-restaurants"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-history"] }),
    ]);
  };
}

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

/** Setup checklist and latest activity, shown above the tabs. */
export function AdminRestaurantHealth({ restaurantId }: { restaurantId: string }) {
  const extras = useRestaurantExtras(restaurantId);
  if (!extras.data) return null;
  const { checklist, lastCallAt, lastOrderAt, calls7d, orders7d, payouts } = extras.data;
  const done = checklist.filter((step) => step.done).length;
  const payout = payouts.find((row) => row.environment === "live") ?? payouts[0];
  return (
    <section className="rounded-2xl border bg-card p-5" aria-label="Restaurant health">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-sans text-base font-semibold">
          Setup: {done} of {checklist.length} done
        </h2>
        <p className="text-xs text-muted-foreground">
          Last 7 days: {calls7d} {calls7d === 1 ? "call" : "calls"} · {orders7d}{" "}
          {orders7d === 1 ? "order" : "orders"}
        </p>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {checklist.map((step) => (
          <li
            key={step.label}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
              step.done ? "bg-primary/10 text-foreground" : "text-muted-foreground"
            }`}
          >
            {step.done ? (
              <CheckCircle2 className="size-3.5 text-primary" />
            ) : (
              <Circle className="size-3.5" />
            )}
            {step.label}
            <span className="sr-only">{step.done ? "done" : "missing"}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted-foreground">Last real call</dt>
          <dd>{lastCallAt ? formatDateTime(lastCallAt) : "None yet"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Last order</dt>
          <dd>{lastOrderAt ? formatDateTime(lastOrderAt) : "None yet"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Payout account</dt>
          <dd>
            {payout
              ? `${PAYOUT_STATE_LABELS[payout.state] ?? payout.state}${payout.environment === "test" ? " (test)" : ""}`
              : "Not started"}
          </dd>
        </div>
      </dl>
    </section>
  );
}

type ReservationFields = {
  reservations_enabled: boolean;
  reservation_min_party_size: number;
  reservation_max_party_size: number;
  reservation_slot_minutes: number;
  reservation_capacity: number;
  reservation_advance_days: number;
  reservation_notice_minutes: number;
  reservation_change_notice_minutes: number;
  reservation_requires_approval: boolean;
  reservation_custom_question: string;
  reservation_question_required: boolean;
  reservation_guest_email_required: boolean;
  reservation_self_service_enabled: boolean;
  reservation_seating_enabled: boolean;
};

const NUMBER_FIELDS: { key: keyof ReservationFields; label: string }[] = [
  { key: "reservation_min_party_size", label: "Smallest party" },
  { key: "reservation_max_party_size", label: "Largest party" },
  { key: "reservation_capacity", label: "Guests per time slot" },
  { key: "reservation_slot_minutes", label: "Slot length (minutes)" },
  { key: "reservation_advance_days", label: "Book up to (days ahead)" },
  { key: "reservation_notice_minutes", label: "Notice needed (minutes)" },
  { key: "reservation_change_notice_minutes", label: "Change cutoff (minutes)" },
];
const SWITCH_FIELDS: { key: keyof ReservationFields; label: string }[] = [
  { key: "reservations_enabled", label: "Reservations on" },
  { key: "reservation_requires_approval", label: "Staff approve each booking" },
  { key: "reservation_guest_email_required", label: "Guest email required" },
  { key: "reservation_question_required", label: "Answer to the question required" },
  { key: "reservation_self_service_enabled", label: "Guests can change or cancel online" },
  { key: "reservation_seating_enabled", label: "Seating areas on" },
];

/** Reservation rules, seating areas and special dates, editable by an admin. */
export function AdminReservationsTab({
  restaurantId,
  restaurant,
}: {
  restaurantId: string;
  restaurant: ReservationFields;
}) {
  const extras = useRestaurantExtras(restaurantId);
  const reload = useReloadRestaurant(restaurantId);
  const pick = (source: ReservationFields): ReservationFields => ({
    reservations_enabled: source.reservations_enabled,
    reservation_min_party_size: source.reservation_min_party_size,
    reservation_max_party_size: source.reservation_max_party_size,
    reservation_slot_minutes: source.reservation_slot_minutes,
    reservation_capacity: source.reservation_capacity,
    reservation_advance_days: source.reservation_advance_days,
    reservation_notice_minutes: source.reservation_notice_minutes,
    reservation_change_notice_minutes: source.reservation_change_notice_minutes,
    reservation_requires_approval: source.reservation_requires_approval,
    reservation_custom_question: source.reservation_custom_question,
    reservation_question_required: source.reservation_question_required,
    reservation_guest_email_required: source.reservation_guest_email_required,
    reservation_self_service_enabled: source.reservation_self_service_enabled,
    reservation_seating_enabled: source.reservation_seating_enabled,
  });
  const [form, setForm] = useState<ReservationFields>(() => pick(restaurant));
  const set = <K extends keyof ReservationFields>(key: K, value: ReservationFields[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = useMutation({
    mutationFn: () => adminUpdateRestaurant({ data: { restaurantId, ...form } }),
    onSuccess: async () => {
      await reload();
      toast.success("Reservation settings saved");
    },
    onError: (error) => toast.error(errorText(error, "Could not save reservation settings")),
  });

  const [areaName, setAreaName] = useState("");
  const [areaCapacity, setAreaCapacity] = useState("20");
  const saveArea = useMutation({
    mutationFn: (area: { id?: string; name: string; capacity: number; active: boolean }) =>
      adminSaveSeatingArea({ data: { restaurantId, ...area } }),
    onSuccess: async () => {
      setAreaName("");
      await reload();
      toast.success("Seating area saved");
    },
    onError: (error) => toast.error(errorText(error, "Could not save the seating area")),
  });

  const [date, setDate] = useState("");
  const [dateLabel, setDateLabel] = useState("");
  const [closed, setClosed] = useState(true);
  const [open, setOpen] = useState("17:00");
  const [close, setClose] = useState("21:00");
  const saveDate = useMutation({
    mutationFn: () =>
      adminSaveSpecialDate({
        data: {
          restaurantId,
          date,
          label: dateLabel,
          is_closed: closed,
          open_time: closed ? null : open,
          close_time: closed ? null : close,
        },
      }),
    onSuccess: async () => {
      setDate("");
      setDateLabel("");
      await reload();
      toast.success("Special date saved");
    },
    onError: (error) => toast.error(errorText(error, "Could not save the special date")),
  });
  const removeDate = useMutation({
    mutationFn: (id: string) => adminRemoveSpecialDate({ data: { restaurantId, id } }),
    onSuccess: reload,
    onError: (error) => toast.error(errorText(error, "Could not remove the special date")),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-5 rounded-2xl border bg-card p-6">
        <h3 className="text-base font-semibold">Reservation rules</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {NUMBER_FIELDS.map(({ key, label }) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={`res-${key}`}>{label}</Label>
              <Input
                id={`res-${key}`}
                type="number"
                min={0}
                required
                value={String(form[key])}
                onChange={(event) => set(key, Number(event.target.value) as never)}
              />
            </div>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {SWITCH_FIELDS.map(({ key, label }) => (
            <label
              key={key}
              className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm"
            >
              {label}
              <Switch
                checked={Boolean(form[key])}
                onCheckedChange={(checked) => set(key, checked as never)}
              />
            </label>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="res-question">Question asked when booking</Label>
          <Input
            id="res-question"
            maxLength={300}
            value={form.reservation_custom_question}
            onChange={(event) => set("reservation_custom_question", event.target.value)}
            placeholder="e.g. Any special occasion?"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Booking hours follow the restaurant's opening hours on the Details & Hours tab.
        </p>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <LoaderCircle className="animate-spin" />}
          Save reservation rules
        </Button>
      </form>

      <section className="space-y-4 rounded-2xl border bg-card p-6">
        <h3 className="text-base font-semibold">Seating areas</h3>
        {!extras.data?.areas.length ? (
          <p className="text-sm text-muted-foreground">No seating areas yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {extras.data.areas.map((area) => (
              <li key={area.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 truncate">
                  {area.name} · {area.capacity} guests
                </span>
                <Switch
                  checked={area.active}
                  disabled={saveArea.isPending}
                  aria-label={`${area.name} in use`}
                  onCheckedChange={(active) =>
                    saveArea.mutate({
                      id: area.id,
                      name: area.name,
                      capacity: area.capacity,
                      active,
                    })
                  }
                />
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            saveArea.mutate({ name: areaName, capacity: Number(areaCapacity), active: true });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="area-name">New area</Label>
            <Input
              id="area-name"
              required
              maxLength={120}
              value={areaName}
              onChange={(event) => setAreaName(event.target.value)}
              placeholder="Courtyard"
            />
          </div>
          <div className="w-28 space-y-1.5">
            <Label htmlFor="area-capacity">Guests</Label>
            <Input
              id="area-capacity"
              type="number"
              min={1}
              max={1000}
              required
              value={areaCapacity}
              onChange={(event) => setAreaCapacity(event.target.value)}
            />
          </div>
          <Button type="submit" variant="outline" disabled={saveArea.isPending}>
            Add area
          </Button>
        </form>
      </section>

      <section className="space-y-4 rounded-2xl border bg-card p-6">
        <h3 className="text-base font-semibold">Special dates</h3>
        {!extras.data?.dates.length ? (
          <p className="text-sm text-muted-foreground">No upcoming special dates.</p>
        ) : (
          <ul className="divide-y text-sm">
            {extras.data.dates.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 truncate">
                  {new Date(`${row.date}T00:00:00`).toLocaleDateString("en-AU", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                  {row.label ? ` · ${row.label}` : ""} ·{" "}
                  {row.is_closed
                    ? "Closed"
                    : `${row.open_time?.slice(0, 5)}–${row.close_time?.slice(0, 5)}`}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label={`Remove special date ${row.date}`}
                  disabled={removeDate.isPending}
                  onClick={() => removeDate.mutate(row.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            saveDate.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="special-date">Date</Label>
            <Input
              id="special-date"
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="special-label">Name</Label>
            <Input
              id="special-label"
              maxLength={120}
              value={dateLabel}
              onChange={(event) => setDateLabel(event.target.value)}
              placeholder="Christmas Day"
            />
          </div>
          <label className="flex h-10 items-center gap-2 text-sm">
            <Switch checked={closed} onCheckedChange={setClosed} /> Closed
          </label>
          {!closed && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="special-open">Opens</Label>
                <Input
                  id="special-open"
                  type="time"
                  required
                  value={open}
                  onChange={(event) => setOpen(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="special-close">Closes</Label>
                <Input
                  id="special-close"
                  type="time"
                  required
                  value={close}
                  onChange={(event) => setClose(event.target.value)}
                />
              </div>
            </>
          )}
          <Button type="submit" variant="outline" disabled={saveDate.isPending}>
            Save date
          </Button>
        </form>
      </section>
    </div>
  );
}

/** Payout account status and Stripe sales/fee summary for one restaurant. */
export function AdminPayoutTab({
  restaurantId,
  canSeeFinance,
}: {
  restaurantId: string;
  canSeeFinance: boolean;
}) {
  const extras = useRestaurantExtras(restaurantId);
  const payouts: Extras["payouts"] = extras.data?.payouts ?? [];
  const finance = useQuery({
    queryKey: ["admin-restaurant-finance", restaurantId, financeEnvironment, "30d"],
    queryFn: () =>
      getAdminRestaurantFinance({
        data: { restaurantId, environment: financeEnvironment, period: "30d" },
      }),
    enabled: canSeeFinance,
  });

  return (
    <div className="space-y-4">
      {canSeeFinance && (
        <section className="space-y-4 rounded-2xl border bg-card p-6 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold">
              Online sales &amp; Stripe fees (Last 30 days ·{" "}
              {financeEnvironment === "live" ? "Live" : "Test"})
            </h3>
            {finance.data && (
              <span className="text-xs text-muted-foreground">
                {finance.data.salesSummary.count} paid{" "}
                {finance.data.salesSummary.count === 1 ? "order" : "orders"}
              </span>
            )}
          </div>
          {finance.isLoading ? (
            <LoaderCircle className="size-5 animate-spin text-primary" />
          ) : finance.data?.error ? (
            <p className="text-muted-foreground">{finance.data.error}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border bg-background p-4">
                <p className="text-xs text-muted-foreground">Total sales (gross)</p>
                <p className="mt-1 text-xl font-semibold">
                  {formatMoneyTotals(finance.data?.salesSummary.gross)}
                </p>
              </div>
              <div className="rounded-xl border bg-background p-4">
                <p className="text-xs text-muted-foreground">Stripe fees charged</p>
                <p className="mt-1 text-xl font-semibold">
                  {formatMoneyTotals(finance.data?.salesSummary.stripeFee)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatStripeFeeBreakdown(
                    finance.data?.salesSummary.processingFee,
                    finance.data?.salesSummary.taxFee,
                    finance.data?.salesSummary.gross,
                    finance.data?.salesSummary.stripeFee,
                  )}
                </p>
              </div>
              <div className="rounded-xl border bg-background p-4">
                <p className="text-xs text-muted-foreground">Net received</p>
                <p className="mt-1 text-xl font-semibold text-primary">
                  {formatMoneyTotals(finance.data?.salesSummary.net)}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="space-y-4 rounded-2xl border bg-card p-6 text-sm">
        <h3 className="text-base font-semibold">Payout account</h3>
        {extras.isLoading ? (
          <LoaderCircle className="size-5 animate-spin text-primary" />
        ) : payouts.length === 0 ? (
          <p className="text-muted-foreground">This restaurant has not started payout setup.</p>
        ) : (
          <ul className="divide-y">
            {payouts.map((account) => (
              <li
                key={account.environment}
                className="grid gap-1 py-3 sm:grid-cols-[8rem_minmax(0,1fr)]"
              >
                <span className="font-medium">
                  {account.environment === "live" ? "Live" : "Test"} account
                </span>
                <span className="text-muted-foreground">
                  {PAYOUT_STATE_LABELS[account.state] ?? account.state}
                  {account.requirementsDue > 0 &&
                    ` · ${account.requirementsDue} detail${account.requirementsDue === 1 ? "" : "s"} still needed`}
                  {account.bankLast4 && ` · bank account ending ${account.bankLast4}`}
                  {account.checkedAt && ` · checked ${formatDateTime(account.checkedAt)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        {canSeeFinance ? (
          <Button asChild variant="outline" size="sm">
            <Link to="/platform/finance">Open admin Finance</Link>
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">Balances are visible to full admins only.</p>
        )}
      </section>
    </div>
  );
}

type MenuData = {
  sections: { id: string; name: string; position: number }[];
  items: {
    section_id: string;
    name: string;
    description: string;
    price_cents: number;
    available: boolean;
    sold_out: boolean;
    dietary_labels: string[];
    allergen_notes: string;
    position: number;
  }[];
};

/** Copy another restaurant's menu in, or export this one as a spreadsheet file. */
export function AdminMenuTools({
  restaurantId,
  restaurantName,
  menu,
  others,
}: {
  restaurantId: string;
  restaurantName: string;
  menu: MenuData;
  others: { id: string; name: string }[];
}) {
  const reload = useReloadRestaurant(restaurantId);
  const [fromId, setFromId] = useState("");
  const copy = useMutation({
    mutationFn: () =>
      adminCopyMenu({ data: { fromRestaurantId: fromId, toRestaurantId: restaurantId } }),
    onSuccess: async (result) => {
      setFromId("");
      await reload();
      toast.success(`Copied ${result.sections} sections and ${result.items} items`);
    },
    onError: (error) => toast.error(errorText(error, "Could not copy the menu")),
  });

  const exportMenu = () => {
    const sectionNames = new Map(menu.sections.map((section) => [section.id, section]));
    const rows = [...menu.items]
      .sort(
        (a, b) =>
          (sectionNames.get(a.section_id)?.position ?? 0) -
            (sectionNames.get(b.section_id)?.position ?? 0) || a.position - b.position,
      )
      .map((item) => [
        sectionNames.get(item.section_id)?.name ?? "",
        item.name,
        item.description,
        (item.price_cents / 100).toFixed(2),
        item.available ? "yes" : "no",
        item.sold_out ? "yes" : "no",
        item.dietary_labels.join("; "),
        item.allergen_notes,
      ]);
    const slug = restaurantName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    downloadCsv(
      `${slug || "restaurant"}-menu.csv`,
      toCsv(
        [
          "Section",
          "Item",
          "Description",
          "Price (AUD)",
          "Available",
          "Sold out",
          "Dietary",
          "Allergens",
        ],
        rows,
      ),
    );
  };

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4">
      <div className="space-y-1.5">
        <Label htmlFor="copy-menu-from">Copy menu from</Label>
        <select
          id="copy-menu-from"
          className="flex h-10 min-w-48 rounded-md border bg-background px-3 text-sm"
          value={fromId}
          onChange={(event) => setFromId(event.target.value)}
        >
          <option value="">Choose a restaurant</option>
          {others.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </select>
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={!fromId || copy.isPending}
        onClick={() => copy.mutate()}
      >
        {copy.isPending && <LoaderCircle className="animate-spin" />}
        Add a copy to this menu
      </Button>
      <Button
        type="button"
        variant="outline"
        className="sm:ml-auto"
        disabled={menu.items.length === 0}
        onClick={exportMenu}
      >
        <Download /> Export menu
      </Button>
    </div>
  );
}
