import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, LoaderCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { TypedConfirmDialog } from "@/components/admin-confirm";
import { Button } from "@/components/ui/button";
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
  adminAssignPhoneNumber,
  adminClearNumberRequest,
  adminEnableAllFreeNumbers,
  adminReleasePhoneNumber,
  adminRepairNumberWebhook,
  adminSetPhoneNumberEnabled,
  listAdminTwilioInventory,
} from "@/lib/admin.functions";
import { formatDateTime } from "@/lib/format";
import { formatAuNumber } from "@/lib/phone-rules";

export const Route = createFileRoute("/_authenticated/platform/phone")({
  head: () => ({
    meta: [
      { title: "Platform phone numbers | 3onShift" },
      { name: "description", content: "Manage restaurant AI phone numbers and connection status." },
      { property: "og:title", content: "Platform phone numbers | 3onShift" },
      {
        property: "og:description",
        content: "Manage restaurant AI phone numbers and connection status.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPhonePage,
});

type NumberFilter = "all" | "enabled" | "disabled" | "linked";

function AdminPhonePage() {
  const queryClient = useQueryClient();
  const invQuery = useQuery({
    queryKey: ["admin-twilio-inventory"],
    queryFn: () => listAdminTwilioInventory(),
    refetchInterval: 30_000,
  });

  const [assignMap, setAssignMap] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<NumberFilter>("all");

  const reload = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-twilio-inventory"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-restaurants"] }),
    ]);
  };

  const toggleEnabledMutation = useMutation({
    mutationFn: (payload: { phoneNumber: string; enabled: boolean }) =>
      adminSetPhoneNumberEnabled({ data: payload }),
    onSuccess: async (res) => {
      await reload();
      toast.success(
        res.enabled
          ? `${formatAuNumber(res.phoneNumber)} enabled for restaurants`
          : `${formatAuNumber(res.phoneNumber)} hidden from restaurants`,
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not update number"),
  });

  const enableAllMutation = useMutation({
    mutationFn: () => adminEnableAllFreeNumbers(),
    onSuccess: async (res) => {
      await reload();
      toast.success(`Enabled ${res.enabledCount} free numbers for restaurants`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not enable numbers"),
  });

  const repairMutation = useMutation({
    mutationFn: (sid: string) => adminRepairNumberWebhook({ data: { sid } }),
    onSuccess: async () => {
      await reload();
      toast.success("Twilio voice webhook updated");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not repair webhook"),
  });

  const assignMutation = useMutation({
    mutationFn: (payload: { restaurantId: string; phoneNumber: string }) =>
      adminAssignPhoneNumber({ data: payload }),
    onSuccess: async () => {
      await reload();
      toast.success("Number assigned");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not assign number"),
  });

  const [releasing, setReleasing] = useState<{
    restaurantId: string;
    restaurantName: string;
    phoneNumber: string;
  } | null>(null);
  const releaseMutation = useMutation({
    mutationFn: (restaurantId: string) => adminReleasePhoneNumber({ data: { restaurantId } }),
    onSuccess: async () => {
      setReleasing(null);
      await reload();
      toast.success("Number released");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not release"),
  });

  const clearReqMutation = useMutation({
    mutationFn: (restaurantId: string) => adminClearNumberRequest({ data: { restaurantId } }),
    onSuccess: async () => {
      await reload();
      toast.success("Number request cleared");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not clear request"),
  });

  const allNumbers = useMemo(() => invQuery.data?.numbers ?? [], [invQuery.data?.numbers]);
  const filteredNumbers = useMemo(() => {
    return allNumbers.filter((n) => {
      if (filter === "enabled") return n.enabled && !n.assignedRestaurantId;
      if (filter === "disabled") return !n.enabled && !n.assignedRestaurantId;
      if (filter === "linked") return Boolean(n.assignedRestaurantId);
      return true;
    });
  }, [allNumbers, filter]);

  const linkedCount = allNumbers.filter((n) => Boolean(n.assignedRestaurantId)).length;
  const enabledFreeCount = allNumbers.filter((n) => n.enabled && !n.assignedRestaurantId).length;
  const disabledCount = allNumbers.filter((n) => !n.enabled && !n.assignedRestaurantId).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Telephony</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Phone numbers &amp; Twilio checks
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage all active Australian Twilio numbers. Restaurants can only see and select numbers
            that are enabled below.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {disabledCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={enableAllMutation.isPending}
              onClick={() => enableAllMutation.mutate()}
            >
              {enableAllMutation.isPending && <LoaderCircle className="animate-spin" />}
              Enable all free ({disabledCount})
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={invQuery.isFetching}
            onClick={async () => {
              const result = await invQuery.refetch();
              const assigned = (result.data?.numbers ?? []).filter((n) => n.assignedRestaurantId);
              const broken = assigned.filter((n) => n.problems.length > 0).length;
              if (result.data?.connected) {
                if (broken)
                  toast.error(`${broken} of ${assigned.length} assigned numbers need attention`);
                else toast.success(`All ${assigned.length} assigned numbers are ready`);
              }
            }}
          >
            <RefreshCw className={invQuery.isFetching ? "animate-spin" : ""} /> Check all numbers
          </Button>
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Active Australian phone numbers</h2>
            {invQuery.data?.connected && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {allNumbers.length} active · {linkedCount} linked · {enabledFreeCount} enabled &amp;
                free · {disabledCount} disabled
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `All (${allNumbers.length})`],
                ["linked", `Linked (${linkedCount})`],
                ["enabled", `Enabled free (${enabledFreeCount})`],
                ["disabled", `Disabled (${disabledCount})`],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={filter === id ? "default" : "outline"}
                className="rounded-full"
                onClick={() => setFilter(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        {invQuery.isLoading ? (
          <LoaderCircle className="mx-auto my-10 animate-spin text-primary" />
        ) : !invQuery.data?.connected ? (
          <p className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
            Twilio is not configured (`TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN` or `TWILIO_API_KEY` + `TWILIO_API_SECRET`).
          </p>
        ) : filteredNumbers.length === 0 ? (
          <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
            No phone numbers match this filter.
          </p>
        ) : (
          <div className="overflow-hidden rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Phone number</TableHead>
                  <TableHead>Linked restaurant</TableHead>
                  <TableHead>Visible to restaurants</TableHead>
                  <TableHead>Last 30 days</TableHead>
                  <TableHead>Health</TableHead>
                  <TableHead>Webhook</TableHead>
                  <TableHead className="text-right">Assign / Release</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredNumbers.map((num) => (
                  <TableRow key={num.sid} className={!num.enabled ? "opacity-65" : undefined}>
                    <TableCell>
                      <p className="font-semibold">{formatAuNumber(num.phoneNumber)}</p>
                      <p className="text-xs text-muted-foreground">{num.sid}</p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {num.assignedRestaurantId ? (
                        <Link
                          to="/platform/restaurants/$restaurantId"
                          params={{ restaurantId: num.assignedRestaurantId }}
                          className="font-medium text-primary hover:underline"
                        >
                          {num.assignedRestaurantName}
                        </Link>
                      ) : (
                        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                          Unassigned
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <label className="flex items-center gap-2 text-xs font-medium">
                        <Switch
                          checked={num.enabled}
                          disabled={
                            Boolean(num.assignedRestaurantId) || toggleEnabledMutation.isPending
                          }
                          onCheckedChange={(checked) =>
                            toggleEnabledMutation.mutate({
                              phoneNumber: num.phoneNumber,
                              enabled: checked,
                            })
                          }
                          aria-label={`Enable ${num.phoneNumber} for restaurants`}
                        />
                        <span>
                          {num.assignedRestaurantId
                            ? "In use"
                            : num.enabled
                              ? "Enabled"
                              : "Disabled"}
                        </span>
                      </label>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {num.assignedRestaurantId ? (
                        <>
                          <p>
                            {num.calls30d} {num.calls30d === 1 ? "call" : "calls"} ·{" "}
                            {num.minutes30d} min
                          </p>
                          <p>
                            {num.lastCallAt
                              ? `Last real call ${formatDateTime(num.lastCallAt)}`
                              : "No real calls yet"}
                          </p>
                        </>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {!num.assignedRestaurantId ? (
                        <span className="text-muted-foreground">Free</span>
                      ) : num.problems.length === 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-primary">
                          <CheckCircle2 className="size-3.5" /> Ready
                        </span>
                      ) : (
                        <ul className="space-y-0.5 text-destructive">
                          {num.problems.map((problem) => (
                            <li key={problem}>{problem}</li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                    <TableCell>
                      {num.webhookSynced ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                          <CheckCircle2 className="size-3.5" /> Synced
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                            <AlertTriangle className="size-3.5" /> Mismatch
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => repairMutation.mutate(num.sid)}
                          >
                            Fix webhook
                          </Button>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {num.assignedRestaurantId ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={releaseMutation.isPending}
                          onClick={() =>
                            setReleasing({
                              restaurantId: num.assignedRestaurantId!,
                              restaurantName: num.assignedRestaurantName ?? "Restaurant",
                              phoneNumber: num.phoneNumber,
                            })
                          }
                        >
                          Release
                        </Button>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <select
                            aria-label={`Assign ${num.phoneNumber}`}
                            className="h-8 rounded-md border bg-background px-2 text-xs"
                            value={assignMap[num.phoneNumber] ?? ""}
                            onChange={(e) =>
                              setAssignMap({ ...assignMap, [num.phoneNumber]: e.target.value })
                            }
                          >
                            <option value="">Assign to…</option>
                            {invQuery.data.restaurants
                              .filter((r) => !r.phoneNumber)
                              .map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name}
                                </option>
                              ))}
                          </select>
                          <Button
                            type="button"
                            size="sm"
                            disabled={!assignMap[num.phoneNumber] || assignMutation.isPending}
                            onClick={() =>
                              assignMutation.mutate({
                                restaurantId: assignMap[num.phoneNumber]!,
                                phoneNumber: num.phoneNumber,
                              })
                            }
                          >
                            Assign
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      {Boolean(invQuery.data?.requests.length) && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Number activation requests</h2>
          <div className="overflow-hidden rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Restaurant</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invQuery.data!.requests.map((req) => (
                  <TableRow key={req.restaurant_id}>
                    <TableCell className="font-medium">{req.restaurantName}</TableCell>
                    <TableCell className="text-xs">
                      {formatAuNumber(req.requested_number)}
                    </TableCell>
                    <TableCell className="text-xs">{req.status}</TableCell>
                    <TableCell className="text-xs text-destructive">
                      {req.error_message || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => clearReqMutation.mutate(req.restaurant_id)}
                      >
                        Clear
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}
      <TypedConfirmDialog
        open={releasing !== null}
        onOpenChange={(open) => !open && setReleasing(null)}
        title="Release this AI number"
        description={`Calls to ${releasing ? formatAuNumber(releasing.phoneNumber) : "this number"} will stop reaching ${releasing?.restaurantName ?? "the restaurant"} straight away.`}
        confirmText={releasing?.restaurantName ?? ""}
        actionLabel="Release number"
        pending={releaseMutation.isPending}
        onConfirm={() => releasing && releaseMutation.mutate(releasing.restaurantId)}
      />
    </div>
  );
}
