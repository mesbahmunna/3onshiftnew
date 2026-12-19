import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { AdminHistoryList, type AdminHistoryFilters } from "@/components/admin-history-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ADMIN_ACTION_GROUPS, type AdminActionGroup, parseActionGroup } from "@/lib/admin";
import { listAdminHistory } from "@/lib/admin-history.functions";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type HistorySearch = {
  group?: AdminActionGroup;
  admin?: string;
  from?: string;
  to?: string;
  q?: string;
};

export const Route = createFileRoute("/_authenticated/platform/history")({
  validateSearch: (search: Record<string, unknown>): HistorySearch => {
    const result: HistorySearch = {};
    const group = parseActionGroup(search["group"]);
    if (group) result.group = group;
    const admin = search["admin"];
    if (typeof admin === "string" && UUID.test(admin)) result.admin = admin;
    const from = search["from"];
    if (typeof from === "string" && DATE.test(from)) result.from = from;
    const to = search["to"];
    if (typeof to === "string" && DATE.test(to)) result.to = to;
    const q = search["q"];
    if (typeof q === "string" && q.trim()) result.q = q.trim().slice(0, 80);
    return result;
  },
  head: () => ({
    meta: [
      { title: "Admin history | 3onShift" },
      { name: "description", content: "A record of every change made by 3onShift admins." },
      { property: "og:title", content: "Admin history | 3onShift" },
      { property: "og:description", content: "A record of every change made by 3onShift admins." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminHistoryPage,
});

const selectClass = "flex h-10 w-full rounded-md border bg-background px-3 text-sm";

function AdminHistoryPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [text, setText] = useState(search.q ?? "");

  // The admin list for the filter comes with any history read.
  const admins = useQuery({
    queryKey: ["admin-history-admins"],
    queryFn: async () => (await listAdminHistory({ data: {} })).admins,
    staleTime: 60_000,
  });

  const update = (patch: Partial<Record<keyof HistorySearch, string | undefined>>) =>
    navigate({
      to: ".",
      replace: true,
      search: (prev) => {
        const next: Record<string, string> = {};
        for (const [key, value] of Object.entries({ ...prev, ...patch })) {
          if (value) next[key] = value;
        }
        return next as HistorySearch;
      },
    });

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === (search.q ?? "")) return;
    const timer = setTimeout(() => update({ q: trimmed || undefined }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const filters: AdminHistoryFilters = {
    ...(search.group ? { group: search.group } : {}),
    ...(search.admin ? { actorId: search.admin } : {}),
    ...(search.from ? { from: search.from } : {}),
    ...(search.to ? { to: search.to } : {}),
    ...(search.q ? { search: search.q } : {}),
  };
  const filtered = Object.keys(filters).length > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Admin history</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every change made in the admin area: who made it, when, and what changed.
        </p>
      </div>

      <div className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1.5 lg:col-span-1">
          <Label htmlFor="history-search">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="history-search"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Name or email"
              className="pl-9"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="history-group">Type of change</Label>
          <select
            id="history-group"
            className={selectClass}
            value={search.group ?? ""}
            onChange={(event) => update({ group: event.target.value || undefined })}
          >
            <option value="">All changes</option>
            {Object.entries(ADMIN_ACTION_GROUPS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="history-admin">Admin</Label>
          <select
            id="history-admin"
            className={selectClass}
            value={search.admin ?? ""}
            onChange={(event) => update({ admin: event.target.value || undefined })}
          >
            <option value="">All admins</option>
            {(admins.data ?? []).map((admin) => (
              <option key={admin.id} value={admin.id}>
                {admin.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="history-from">From</Label>
          <Input
            id="history-from"
            type="date"
            value={search.from ?? ""}
            onChange={(event) => update({ from: event.target.value || undefined })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="history-to">To</Label>
          <Input
            id="history-to"
            type="date"
            value={search.to ?? ""}
            onChange={(event) => update({ to: event.target.value || undefined })}
          />
        </div>
        {filtered && (
          <div className="sm:col-span-2 lg:col-span-5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setText("");
                void navigate({ to: ".", replace: true, search: {} });
              }}
            >
              Clear filters
            </Button>
          </div>
        )}
      </div>

      <AdminHistoryList filters={filters} />
    </div>
  );
}
