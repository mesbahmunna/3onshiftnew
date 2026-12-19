import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  CreditCard,
  Gauge,
  History,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  Search,
  Settings,
  Store,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ADMIN_LEVEL_LABELS, type AdminLevel, adminCan } from "@/lib/admin";
import { listAdminRestaurantNames } from "@/lib/admin-reporting.functions";
import { cn } from "@/lib/utils";

const adminNav = [
  { to: "/platform", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/platform/restaurants", label: "Restaurants", icon: Store, exact: false },
  { to: "/platform/users", label: "Users & Admins", icon: Users, exact: true },
  { to: "/platform/phone", label: "Phone & Twilio", icon: PhoneCall, exact: true },
  { to: "/platform/activity", label: "Live Activity", icon: Activity, exact: true },
  { to: "/platform/usage", label: "AI Usage", icon: Gauge, exact: true },
  { to: "/platform/finance", label: "Finance", icon: Wallet, exact: true, fullOnly: true },
  { to: "/platform/subscriptions", label: "Packages & pricing", icon: CreditCard, exact: true, fullOnly: true },
  { to: "/platform/history", label: "History", icon: History, exact: true },
  { to: "/platform/settings", label: "Settings", icon: Settings, exact: true },
] as const;

const COLLAPSE_KEY = "3onshift-admin-sidebar-collapsed";

type RestaurantName = { id: string; name: string; suburb: string; state: string };
type LoadRestaurants = () => Promise<RestaurantName[]>;

/** Finds a restaurant by name or suburb from any admin page and opens it. */
function RestaurantSearch({ load }: { load: LoadRestaurants }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["admin-restaurant-names"], queryFn: load, staleTime: 5 * 60_000, enabled: open });
  const needle = text.trim().toLowerCase();
  const matches = (query.data ?? [])
    .filter((row) => !needle || `${row.name} ${row.suburb} ${row.state}`.toLowerCase().includes(needle))
    .slice(0, 8);
  const choose = (restaurantId: string) => {
    setOpen(false);
    setText("");
    void navigate({ to: "/platform/restaurants/$restaurantId", params: { restaurantId } });
  };
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={box} className="relative min-w-0 flex-1 sm:max-w-sm">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        type="text"
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls="admin-restaurant-results"
        aria-label="Find a restaurant"
        placeholder="Find a restaurant"
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "Enter" && matches[0]) choose(matches[0].id);
        }}
        className="rounded-full pl-9"
      />
      {open && (
        <div
          id="admin-restaurant-results"
          role="listbox"
          aria-label="Restaurants"
          className="absolute inset-x-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-xl border bg-popover p-1 text-sm shadow-lg"
        >
          {query.isLoading ? (
            <p className="px-3 py-2 text-muted-foreground">Loading restaurants…</p>
          ) : query.error ? (
            <p className="px-3 py-2 text-destructive">
              Could not load restaurants.{" "}
              <button type="button" className="underline" onClick={() => void query.refetch()}>
                Try again
              </button>
            </p>
          ) : matches.length === 0 ? (
            <p className="px-3 py-2 text-muted-foreground">No restaurant matches.</p>
          ) : (
            matches.map((row) => (
              <button
                key={row.id}
                type="button"
                role="option"
                aria-selected="false"
                onClick={() => choose(row.id)}
                className="block w-full rounded-lg px-3 py-2 text-left hover:bg-accent"
              >
                <span className="block truncate font-medium">{row.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[row.suburb, row.state].filter(Boolean).join(", ") || "No address yet"}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function AdminShell({
  level,
  children,
  loadRestaurants = listAdminRestaurantNames,
}: {
  level: AdminLevel;
  children: ReactNode;
  loadRestaurants?: LoadRestaurants;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1"), []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
  };

  const sidebar = (compact: boolean) => (
    <>
      <div className={cn("pb-6 pt-6", compact ? "px-2" : "px-5")}>
        {compact ? (
          <Link to="/platform" aria-label="3onShift platform overview" className="mx-auto flex size-10 items-center justify-center rounded-md bg-background">
            <img src="/favicon.png" alt="" width={64} height={64} className="size-7" />
          </Link>
        ) : (
          <>
            <Brand inverse />
            <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.16em] text-sidebar-foreground/60">
              Platform Admin · {ADMIN_LEVEL_LABELS[level]}
            </p>
          </>
        )}
      </div>
      <nav className={cn("flex-1 space-y-1 overflow-y-auto", compact ? "px-2" : "px-3")} aria-label="Platform administration">
        {adminNav
          .filter((item) => !("fullOnly" in item) || adminCan(level, "finance"))
          .map(({ to, label, icon: Icon, exact }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              activeOptions={{ exact, includeSearch: false }}
              title={compact ? label : undefined}
              aria-label={compact ? label : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl py-2.5 text-sm font-medium text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                compact ? "justify-center px-0" : "px-3",
              )}
              activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm" }}
            >
              <Icon className="size-[18px] shrink-0" />
              {!compact && label}
            </Link>
          ))}
      </nav>
    </>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside className={cn("fixed inset-y-0 left-0 z-40 hidden flex-col bg-sidebar lg:flex", collapsed ? "w-16" : "w-64")}>
        {sidebar(collapsed)}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button className="absolute inset-0 bg-foreground/30" aria-label="Close admin menu" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-[min(19rem,88vw)] flex-col bg-sidebar shadow-2xl">
            <button className="absolute right-4 top-6 z-10 text-sidebar-foreground" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
              <X />
            </button>
            {sidebar(false)}
          </aside>
        </div>
      )}
      <div className={collapsed ? "lg:pl-16" : "lg:pl-64"}>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Button variant="ghost" size="icon" className="shrink-0 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open admin navigation">
              <Menu />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden shrink-0 lg:inline-flex"
              onClick={toggle}
              aria-label={collapsed ? "Expand the menu" : "Collapse the menu"}
              aria-pressed={collapsed}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <RestaurantSearch load={loadRestaurants} />
          </div>
        </header>
        <main className="mx-auto max-w-[1760px] p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
