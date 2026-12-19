import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, NotebookPen, Search, ShieldCheck, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { TypedConfirmDialog } from "@/components/admin-confirm";
import { AdminHistoryList } from "@/components/admin-history-list";
import { AdminNotes } from "@/components/admin-notes";
import { Button } from "@/components/ui/button";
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
  adminCreateOrInviteUser,
  adminRemoveRestaurantRole,
  adminSetPlatformAdmin,
  adminSetRestaurantRole,
  adminToggleUserBan,
  getAdminAccess,
  listAdminUsers,
} from "@/lib/admin.functions";
import {
  ADMIN_LEVELS,
  ADMIN_LEVEL_LABELS,
  ADMIN_USER_FILTERS,
  type AdminLevel,
  type AdminUserFilter,
  adminCan,
  matchesUserFilter,
} from "@/lib/admin";
import { adminSendPasswordReset, adminTransferOwnership } from "@/lib/admin-users.functions";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/platform/users")({
  head: () => ({
    meta: [
      { title: "Platform users | 3onShift" },
      { name: "description", content: "Manage 3onShift accounts and restaurant team access." },
      { property: "og:title", content: "Platform users | 3onShift" },
      {
        property: "og:description",
        content: "Manage 3onShift accounts and restaurant team access.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => listAdminUsers(),
  });

  const access = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => getAdminAccess(),
    staleTime: 60_000,
  });
  const myLevel = access.data?.level ?? "support";
  const canManageAdmins = adminCan(myLevel, "manage_admins");
  const [confirming, setConfirming] = useState<{
    kind: "revoke" | "block";
    userId: string;
    email: string;
  } | null>(null);
  // Stays set while the dialog closes, so its wording does not change mid-animation.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const askConfirm = (next: { kind: "revoke" | "block"; userId: string; email: string }) => {
    setConfirming(next);
    setConfirmOpen(true);
  };
  const [detailUserId, setDetailUserId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<AdminUserFilter>("all");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteRestaurantId, setInviteRestaurantId] = useState("");
  const [inviteRole, setInviteRole] = useState<"owner" | "staff">("owner");

  const [assignTargetUserId, setAssignTargetUserId] = useState<string | null>(null);
  const [assignRestId, setAssignRestId] = useState("");
  const [assignRole, setAssignRole] = useState<"owner" | "staff">("staff");

  const reload = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-history"] });
  };

  const toggleAdmin = useMutation({
    mutationFn: (payload: { userId: string; enabled: boolean; level?: AdminLevel }) =>
      adminSetPlatformAdmin({ data: payload }),
    onSuccess: async () => {
      setConfirmOpen(false);
      await reload();
      toast.success("Platform admin updated");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update admin"),
  });

  const toggleBan = useMutation({
    mutationFn: (payload: { userId: string; disabled: boolean }) =>
      adminToggleUserBan({ data: payload }),
    onSuccess: async () => {
      setConfirmOpen(false);
      await reload();
      toast.success("Account status updated");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update account"),
  });

  const removeRole = useMutation({
    mutationFn: (payload: { userId: string; restaurantId: string }) =>
      adminRemoveRestaurantRole({ data: payload }),
    onSuccess: async () => {
      await reload();
      toast.success("Membership removed");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not remove"),
  });

  const setRole = useMutation({
    mutationFn: (payload: { userId: string; restaurantId: string; role: "owner" | "staff" }) =>
      adminSetRestaurantRole({ data: payload }),
    onSuccess: async () => {
      setAssignTargetUserId(null);
      setAssignRestId("");
      await reload();
      toast.success("Restaurant role saved");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save role"),
  });

  const sendReset = useMutation({
    mutationFn: (userId: string) =>
      adminSendPasswordReset({ data: { userId, origin: window.location.origin } }),
    onSuccess: async () => {
      await reload();
      toast.success("Password reset email sent");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not send the email"),
  });
  const [newOwners, setNewOwners] = useState<Record<string, string>>({});
  const moveOwnership = useMutation({
    mutationFn: (payload: { restaurantId: string; toUserId: string }) =>
      adminTransferOwnership({ data: payload }),
    onSuccess: async () => {
      setNewOwners({});
      await reload();
      toast.success("Ownership moved");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not move ownership"),
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      adminCreateOrInviteUser({
        data: {
          email: inviteEmail,
          displayName: inviteName,
          phone: invitePhone || undefined,
          restaurantId: inviteRestaurantId || undefined,
          role: inviteRole,
        },
      }),
    onSuccess: async () => {
      setInviteOpen(false);
      setInviteEmail("");
      setInviteName("");
      setInvitePhone("");
      setInviteRestaurantId("");
      await reload();
      toast.success("Invitation sent");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not invite user"),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data?.users ?? []).filter((u) => {
      if (!matchesUserFilter(u, roleFilter)) return false;
      if (!q) return true;
      return [u.email, u.displayName, u.phone].join(" ").toLowerCase().includes(q);
    });
  }, [query.data, search, roleFilter]);

  function handleInvite(e: FormEvent) {
    e.preventDefault();
    inviteMutation.mutate();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Users</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Users &amp; platform admins
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManageAdmins
              ? "Invite accounts, assign restaurant owners/staff, and manage platform admins."
              : "Manage staff access and password resets for restaurant accounts."}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email or phone…"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ADMIN_USER_FILTERS.map(({ id, label }) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={roleFilter === id ? "default" : "outline"}
              className="rounded-full"
              onClick={() => setRoleFilter(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-16">
          <LoaderCircle className="size-7 animate-spin text-primary" />
        </div>
      ) : query.error ? (
        <div className="rounded-2xl border bg-card p-6 text-sm text-destructive">
          {query.error instanceof Error ? query.error.message : "Could not load users"}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Restaurants</TableHead>
                <TableHead>Platform Admin</TableHead>
                <TableHead>Last sign in</TableHead>
                <TableHead>Account Active</TableHead>
                <TableHead className="text-right">Notes & history</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <p className="font-medium">{u.displayName || "—"}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                    <p className="text-xs text-muted-foreground">
                      Joined {formatDateTime(u.createdAt)}
                      {!u.emailConfirmed && " · email not confirmed"}
                    </p>
                    {u.phone && <p className="text-xs text-muted-foreground">{u.phone}</p>}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {u.memberships.map((m) => (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs"
                        >
                          <span>
                            {m.restaurantName} ({m.role})
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${m.restaurantName}`}
                            onClick={() =>
                              removeRole.mutate({ userId: u.id, restaurantId: m.restaurantId })
                            }
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <X className="size-3" />
                          </button>
                        </span>
                      ))}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-xs"
                        onClick={() => setAssignTargetUserId(u.id)}
                      >
                        + Assign
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 text-xs">
                      <Switch
                        checked={u.isPlatformAdmin}
                        disabled={toggleAdmin.isPending || !canManageAdmins}
                        aria-label={`Platform admin for ${u.email}`}
                        onCheckedChange={(checked) =>
                          checked
                            ? toggleAdmin.mutate({ userId: u.id, enabled: true, level: "support" })
                            : askConfirm({ kind: "revoke", userId: u.id, email: u.email })
                        }
                      />
                      {u.adminLevel &&
                        (canManageAdmins ? (
                          <select
                            aria-label={`Admin level for ${u.email}`}
                            className="h-8 rounded-md border bg-background px-2 text-xs"
                            value={u.adminLevel}
                            disabled={toggleAdmin.isPending}
                            onChange={(event) =>
                              toggleAdmin.mutate({
                                userId: u.id,
                                enabled: true,
                                level: event.target.value as AdminLevel,
                              })
                            }
                          >
                            {ADMIN_LEVELS.map((level) => (
                              <option key={level} value={level}>
                                {ADMIN_LEVEL_LABELS[level]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="size-3.5 text-primary" />
                            {ADMIN_LEVEL_LABELS[u.adminLevel]}
                          </span>
                        ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {u.lastSignInAt ? formatDateTime(u.lastSignInAt) : "Never"}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={!u.disabled}
                      disabled={toggleBan.isPending}
                      onCheckedChange={(active) =>
                        active
                          ? toggleBan.mutate({ userId: u.id, disabled: false })
                          : askConfirm({ kind: "block", userId: u.id, email: u.email })
                      }
                      aria-label={`Toggle account active for ${u.email}`}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDetailUserId(u.id)}
                      aria-label={`Notes and history for ${u.email}`}
                    >
                      <NotebookPen /> Notes
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <TypedConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={confirming?.kind === "revoke" ? "Remove admin access" : "Block this account"}
        description={
          confirming?.kind === "revoke"
            ? "This person will no longer be able to open the admin area."
            : "This person will be signed out and unable to sign in until the account is unblocked."
        }
        confirmText={confirming?.email ?? ""}
        actionLabel={confirming?.kind === "revoke" ? "Remove admin" : "Block account"}
        pending={toggleAdmin.isPending || toggleBan.isPending}
        onConfirm={() => {
          if (!confirming) return;
          if (confirming.kind === "revoke") {
            toggleAdmin.mutate({ userId: confirming.userId, enabled: false });
          } else {
            toggleBan.mutate({ userId: confirming.userId, disabled: true });
          }
        }}
      />

      <Dialog open={detailUserId !== null} onOpenChange={(open) => !open && setDetailUserId(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {(query.data?.users ?? []).find((u) => u.id === detailUserId)?.email ?? "User"}
            </DialogTitle>
            <DialogDescription>Private notes and admin changes about this user.</DialogDescription>
          </DialogHeader>
          {detailUserId && (
            <div className="space-y-6">
              <UserActions
                user={(query.data?.users ?? []).find((u) => u.id === detailUserId)}
                everyone={query.data?.users ?? []}
                newOwners={newOwners}
                onPickOwner={(restaurantId, userId) =>
                  setNewOwners((current) => ({ ...current, [restaurantId]: userId }))
                }
                onSendReset={() => sendReset.mutate(detailUserId)}
                sendingReset={sendReset.isPending}
                onMove={(restaurantId, toUserId) =>
                  moveOwnership.mutate({ restaurantId, toUserId })
                }
                moving={moveOwnership.isPending}
              />
              <AdminNotes targetType="user" targetId={detailUserId} />
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Admin changes</h3>
                <AdminHistoryList filters={{ targetUserId: detailUserId }} />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Invite user</DialogTitle>
            <DialogDescription>
              Sends an email invitation and optionally links them to a restaurant.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleInvite} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                required
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="owner@restaurant.com.au"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Display name</Label>
              <Input
                required
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Alex Rossi"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Phone (optional)</Label>
              <Input
                value={invitePhone}
                onChange={(e) => setInvitePhone(e.target.value)}
                placeholder="+61 400 000 000"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
              <div className="space-y-1.5">
                <Label>Restaurant (optional)</Label>
                <select
                  className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={inviteRestaurantId}
                  onChange={(e) => setInviteRestaurantId(e.target.value)}
                >
                  <option value="">None yet</option>
                  {(query.data?.restaurants ?? []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Role</Label>
                <select
                  className="flex h-10 w-full rounded-md border bg-background px-2 text-sm"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value === "staff" ? "staff" : "owner")}
                >
                  <option value="owner">owner</option>
                  <option value="staff">staff</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={inviteMutation.isPending}>
                {inviteMutation.isPending && <LoaderCircle className="animate-spin" />}
                Send invite
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(assignTargetUserId)}
        onOpenChange={(open) => {
          if (!open) setAssignTargetUserId(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Assign to restaurant</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Restaurant</Label>
              <select
                className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={assignRestId}
                onChange={(e) => setAssignRestId(e.target.value)}
              >
                <option value="">Choose restaurant…</option>
                {(query.data?.restaurants ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <select
                className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={assignRole}
                onChange={(e) => setAssignRole(e.target.value === "owner" ? "owner" : "staff")}
              >
                <option value="owner">owner</option>
                <option value="staff">staff</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setAssignTargetUserId(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!assignRestId || setRole.isPending}
                onClick={() =>
                  setRole.mutate({
                    userId: assignTargetUserId!,
                    restaurantId: assignRestId,
                    role: assignRole,
                  })
                }
              >
                Save role
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type AdminUser = Awaited<ReturnType<typeof listAdminUsers>>["users"][number];

function UserActions({
  user,
  everyone,
  newOwners,
  onPickOwner,
  onSendReset,
  sendingReset,
  onMove,
  moving,
}: {
  user: AdminUser | undefined;
  everyone: AdminUser[];
  newOwners: Record<string, string>;
  onPickOwner: (restaurantId: string, userId: string) => void;
  onSendReset: () => void;
  sendingReset: boolean;
  onMove: (restaurantId: string, toUserId: string) => void;
  moving: boolean;
}) {
  if (!user) return null;
  const owned = user.memberships.filter((m) => m.role === "owner");
  return (
    <div className="space-y-4 rounded-xl border p-4 text-sm">
      <dl className="grid gap-2 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Joined</dt>
          <dd>{formatDateTime(user.createdAt)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Last sign in</dt>
          <dd>{user.lastSignInAt ? formatDateTime(user.lastSignInAt) : "Never"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Email</dt>
          <dd>{user.emailConfirmed ? "Confirmed" : "Not confirmed"}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={sendingReset}
          onClick={onSendReset}
        >
          {sendingReset && <LoaderCircle className="animate-spin" />}
          Send password reset email
        </Button>
        <span className="text-xs text-muted-foreground">
          Also works for someone who lost their invitation.
        </span>
      </div>
      {owned.map((membership) => {
        const picked = newOwners[membership.restaurantId] ?? "";
        return (
          <div key={membership.id} className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor={`owner-${membership.id}`} className="text-xs">
                Move ownership of {membership.restaurantName} to
              </Label>
              <select
                id={`owner-${membership.id}`}
                className="flex h-9 min-w-56 rounded-md border bg-background px-2 text-sm"
                value={picked}
                onChange={(event) => onPickOwner(membership.restaurantId, event.target.value)}
              >
                <option value="">Choose a user</option>
                {everyone
                  .filter((other) => other.id !== user.id && !other.disabled)
                  .map((other) => (
                    <option key={other.id} value={other.id}>
                      {other.displayName ? `${other.displayName} (${other.email})` : other.email}
                    </option>
                  ))}
              </select>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!picked || moving}
              onClick={() => onMove(membership.restaurantId, picked)}
            >
              Move ownership
            </Button>
          </div>
        );
      })}
    </div>
  );
}
