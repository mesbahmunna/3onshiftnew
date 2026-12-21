import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, LoaderCircle, LogIn, Plus, Search, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  PAYOUT_STATE_LABELS,
  adminCan,
  filterAdminRestaurants,
  type AdminRestaurantFilter,
} from "@/lib/admin";
import { adminBulkSetAiPaused, adminLoginAsRestaurant } from "@/lib/admin-restaurants.functions";
import { downloadCsv, toCsv } from "@/lib/csv";
import {
  adminCreateRestaurant,
  adminDeleteRestaurant,
  adminUpdateRestaurant,
  getAdminAccess,
  listAdminRestaurants,
  listAdminUsers,
} from "@/lib/admin.functions";
import { AUSTRALIAN_STATES, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/platform/restaurants")({
  head: () => ({
    meta: [
      { title: "Platform restaurants | 3onShift" },
      {
        name: "description",
        content: "Manage restaurant workspaces and setup status across 3onShift.",
      },
      { property: "og:title", content: "Platform restaurants | 3onShift" },
      {
        property: "og:description",
        content: "Manage restaurant workspaces and setup status across 3onShift.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminRestaurantsPage,
});

const FILTER_TABS: Array<{ id: AdminRestaurantFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "live", label: "Live" },
  { id: "paused", label: "Paused" },
  { id: "setup", label: "In setup" },
  { id: "no_ghl", label: "No GHL" },
];

function AdminRestaurantsPage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["admin-restaurants"],
    queryFn: () => listAdminRestaurants(),
  });
  const usersQuery = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => listAdminUsers(),
  });
  const accessQuery = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => getAdminAccess(),
    staleTime: 60_000,
  });
  const canManagePackages = adminCan(accessQuery.data?.level ?? "support", "platform_settings");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AdminRestaurantFilter>("all");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [payoutFilter, setPayoutFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [ownerUserId, setOwnerUserId] = useState("");
  const [packageId, setPackageId] = useState<"starter" | "growth" | "complete">("starter");

  const toggleFlag = useMutation({
    mutationFn: (payload: { restaurantId: string; is_live?: boolean; ai_paused?: boolean }) =>
      adminUpdateRestaurant({ data: payload }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-restaurants"] });
      toast.success("Restaurant updated");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update"),
  });

  const bulkPause = useMutation({
    mutationFn: (paused: boolean) =>
      adminBulkSetAiPaused({ data: { restaurantIds: selected, paused } }),
    onSuccess: async (result, paused) => {
      setSelected([]);
      await queryClient.invalidateQueries({ queryKey: ["admin-restaurants"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-history"] });
      toast.success(
        `AI ${paused ? "paused" : "resumed"} for ${result.changed} restaurant${result.changed === 1 ? "" : "s"}`,
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update"),
  });

  const exportList = () =>
    downloadCsv(
      "3onShift-restaurants.csv",
      toCsv(
        [
          "Restaurant",
          "Suburb",
          "State",
          "Owner",
          "Owner email",
          "GoHighLevel",
          "Live",
          "AI paused",
          "Setup steps done",
          "Calls (7 days)",
          "Orders (7 days)",
          "Last activity",
          "Payout account",
          "Created",
        ],
        filtered.map((r) => [
          r.name,
          r.suburb,
          r.state,
          r.ownerName,
          r.ownerEmail,
          r.ghlConnected ? "connected" : "not_set_up",
          r.is_live ? "yes" : "no",
          r.ai_paused ? "yes" : "no",
          `${r.checklist.filter((step) => step.done).length}/${r.checklist.length}`,
          r.calls7d,
          r.orders7d,
          r.lastActivityAt ?? "",
          `${PAYOUT_STATE_LABELS[r.payoutState] ?? r.payoutState}${r.payoutIsTest ? " (test)" : ""}`,
          r.created_at,
        ]),
      ),
    );

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState("");

  const deleteMutation = useMutation({
    mutationFn: () =>
      adminDeleteRestaurant({
        data: { restaurantId: deleteTarget!.id, confirmName: confirmDeleteName },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-restaurants"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-packages"] });
      toast.success(`Deleted ${deleteTarget?.name}`);
      setDeleteTarget(null);
      setConfirmDeleteName("");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not delete"),
  });

  const navigate = useNavigate();

  const loginAsMutation = useMutation({
    mutationFn: async (restaurantId: string) => {
      const { tokenHash, email, adminReturnAssertion } = await adminLoginAsRestaurant({
        data: { restaurantId },
      });
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("dineline_admin_return_assertion", adminReturnAssertion);
      }
      await supabase.auth.signOut({ scope: "local" });
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "magiclink",
      });
      if (error) {
        if (typeof window !== "undefined") {
          window.sessionStorage.removeItem("dineline_admin_return_assertion");
        }
        throw new Error(error.message);
      }
      return email;
    },
    onSuccess: async (email) => {
      await queryClient.cancelQueries();
      queryClient.clear();
      await queryClient.refetchQueries({ queryKey: ["workspace"] });
      toast.success(`Signed in as ${email}`);
      window.location.assign("/dashboard");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not log in as restaurant"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminCreateRestaurant({
        data: { name: newName, notificationEmail: newEmail, ownerUserId, packageId },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-restaurants"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-packages"] });
      setCreateOpen(false);
      setNewName("");
      setNewEmail("");
      setOwnerUserId("");
      setPackageId("starter");
      toast.success("Restaurant created");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not create"),
  });

  const filtered = useMemo(
    () =>
      filterAdminRestaurants(query.data ?? [], {
        search,
        status,
        state: stateFilter,
        payout: payoutFilter,
      }),
    [query.data, search, status, stateFilter, payoutFilter],
  );

  function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    if (!ownerUserId) {
      toast.error("Select an owner user");
      return;
    }
    createMutation.mutate();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Restaurants</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">All restaurants</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Edit details, menus, GoHighLevel, and live availability for any venue.
          </p>
        </div>
        {canManagePackages && (
          <Button asChild className="rounded-xl">
            <Link to="/platform/subscriptions">
              <Plus /> Create restaurant
            </Link>
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, suburb, postcode, slug or phone…"
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by state"
          className="h-10 rounded-md border bg-background px-3 text-sm"
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
        >
          <option value="ALL">All states</option>
          {AUSTRALIAN_STATES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by payout account"
          className="h-10 rounded-md border bg-background px-3 text-sm"
          value={payoutFilter}
          onChange={(e) => setPayoutFilter(e.target.value)}
        >
          <option value="all">All payout accounts</option>
          {Object.entries(PAYOUT_STATE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              Payouts: {label}
            </option>
          ))}
        </select>
        <Button type="button" variant="outline" disabled={!filtered.length} onClick={exportList}>
          <Download /> Export list
        </Button>
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3 text-sm">
          <span className="font-medium">{selected.length} selected</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={bulkPause.isPending}
            onClick={() => bulkPause.mutate(true)}
          >
            Pause AI
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={bulkPause.isPending}
            onClick={() => bulkPause.mutate(false)}
          >
            Resume AI
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelected([])}>
            Clear
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {FILTER_TABS.map((tab) => (
          <Button
            key={tab.id}
            type="button"
            variant={status === tab.id ? "default" : "outline"}
            size="sm"
            className="rounded-full"
            onClick={() => setStatus(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-16">
          <LoaderCircle className="size-7 animate-spin text-primary" />
        </div>
      ) : query.error ? (
        <div className="rounded-2xl border bg-card p-6 text-sm text-destructive">
          {query.error instanceof Error ? query.error.message : "Could not load restaurants"}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-12 text-center text-sm text-muted-foreground">
          <Store className="mx-auto mb-3 size-6 text-muted-foreground" />
          No restaurants match your filter.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <Checkbox
                    aria-label="Select all shown restaurants"
                    checked={filtered.length > 0 && filtered.every((r) => selected.includes(r.id))}
                    onCheckedChange={(checked) =>
                      setSelected(checked ? filtered.map((r) => r.id) : [])
                    }
                  />
                </TableHead>
                <TableHead>Restaurant</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>GoHighLevel</TableHead>
                <TableHead>Live</TableHead>
                <TableHead>AI Active</TableHead>
                <TableHead>Activity</TableHead>
                <TableHead>Payouts</TableHead>
                <TableHead className="text-right">Manage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Checkbox
                      aria-label={`Select ${r.name}`}
                      checked={selected.includes(r.id)}
                      onCheckedChange={(checked) =>
                        setSelected((current) =>
                          checked ? [...current, r.id] : current.filter((id) => id !== r.id),
                        )
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Link
                      to="/platform/restaurants/$restaurantId"
                      params={{ restaurantId: r.id }}
                      className="font-semibold hover:underline"
                    >
                      {r.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {[r.suburb, r.state, r.postcode].filter(Boolean).join(" ") || "No address"} ·{" "}
                      Setup {r.checklist.filter((step) => step.done).length}/{r.checklist.length} ·{" "}
                      Package: {r.package ? r.package : "Unassigned"}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs">
                    <p className="font-medium">{r.ownerName || "—"}</p>
                    <p className="text-muted-foreground">{r.ownerEmail || "—"}</p>
                  </TableCell>
                  <TableCell className="text-xs">
                    {r.ghlConnected ? (
                      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary">
                        Connected
                      </span>
                    ) : (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                        Not set up
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={r.is_live}
                      disabled={toggleFlag.isPending}
                      onCheckedChange={(checked) =>
                        toggleFlag.mutate({ restaurantId: r.id, is_live: checked })
                      }
                      aria-label={`Toggle live for ${r.name}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={!r.ai_paused}
                      disabled={toggleFlag.isPending}
                      onCheckedChange={(active) =>
                        toggleFlag.mutate({ restaurantId: r.id, ai_paused: !active })
                      }
                      aria-label={`Toggle AI active for ${r.name}`}
                    />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    <p>
                      {r.calls7d} calls · {r.orders7d} orders in 7 days
                    </p>
                    <p>
                      {r.lastActivityAt
                        ? `Last activity ${formatDateTime(r.lastActivityAt)}`
                        : "No real activity yet"}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs">
                    {PAYOUT_STATE_LABELS[r.payoutState] ?? r.payoutState}
                    {r.payoutIsTest && <span className="text-muted-foreground"> (test)</span>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={loginAsMutation.isPending}
                        onClick={() => loginAsMutation.mutate(r.id)}
                      >
                        <LogIn className="size-3.5" />
                        Login as restaurant
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <Link
                          to="/platform/restaurants/$restaurantId"
                          params={{ restaurantId: r.id }}
                        >
                          Manage
                        </Link>
                      </Button>
                      {accessQuery.data?.level &&
                        adminCan(accessQuery.data.level, "delete_restaurant") && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`Delete ${r.name}`}
                          onClick={() => {
                            setDeleteTarget({ id: r.id, name: r.name });
                            setConfirmDeleteName("");
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setConfirmDeleteName("");
          }
        }}
      >
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Delete restaurant</DialogTitle>
            <DialogDescription>
              This permanently removes <strong>{deleteTarget?.name}</strong> and its stored menus,
              orders, reservations, and GoHighLevel configuration. Type{" "}
              <strong>{deleteTarget?.name}</strong> to confirm.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              deleteMutation.mutate();
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="confirm-delete-name">Restaurant name</Label>
              <Input
                id="confirm-delete-name"
                value={confirmDeleteName}
                onChange={(e) => setConfirmDeleteName(e.target.value)}
                placeholder={deleteTarget?.name}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDeleteTarget(null);
                  setConfirmDeleteName("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  deleteMutation.isPending ||
                  confirmDeleteName.trim().toLowerCase() !==
                    (deleteTarget?.name.trim().toLowerCase() ?? "")
                }
              >
                {deleteMutation.isPending && <LoaderCircle className="size-4 animate-spin" />}
                Delete permanently
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create restaurant</DialogTitle>
            <DialogDescription>
              Provision a new restaurant workspace and assign its primary owner.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-new-rest-name">Restaurant name</Label>
              <Input
                id="admin-new-rest-name"
                required
                minLength={2}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Fiori Cucina"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-new-rest-email">Order notification email</Label>
              <Input
                id="admin-new-rest-email"
                required
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="orders@restaurant.com.au"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-new-rest-owner">Owner account</Label>
              <select
                id="admin-new-rest-owner"
                required
                className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={ownerUserId}
                onChange={(e) => setOwnerUserId(e.target.value)}
              >
                <option value="">Select user…</option>
                {(usersQuery.data?.users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName ? `${u.displayName} (${u.email})` : u.email}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-new-rest-package">Package</Label>
              <select
                id="admin-new-rest-package"
                className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={packageId}
                onChange={(e) => setPackageId(e.target.value as "starter" | "growth" | "complete")}
              >
                <option value="starter">Starter (AI phone &amp; orders)</option>
                <option value="growth">Growth (Starter + website widget)</option>
                <option value="complete">Complete (Growth + table bookings)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending && <LoaderCircle className="animate-spin" />}
                Create
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
