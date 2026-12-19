import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AudioLines,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  PhoneCall,
  Settings,
  ShieldCheck,
  Store,
  Wallet,
  X,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { LiveNotifications } from "@/components/live-notifications";
import { NavPlanLockIcon } from "@/components/plan-feature-gate";
import { Button } from "@/components/ui/button";
import { useRestaurant } from "@/components/restaurant-provider";
import { supabase } from "@/integrations/supabase/client";
import { getIsPlatformAdmin } from "@/lib/admin.functions";
import { adminReturnToPlatform } from "@/lib/admin-restaurants.functions";
import { getPlatformBanner } from "@/lib/admin-settings.functions";
import { cn } from "@/lib/utils";

const navigation = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/orders", label: "Live orders", icon: ClipboardList },
  { to: "/reservations", label: "Reservations", icon: CalendarDays },
  { to: "/menu", label: "Menu", icon: BookOpen },
  { to: "/receptionist", label: "AI receptionist", icon: AudioLines },
  { to: "/website", label: "Website widget", icon: Globe },
  { to: "/calls", label: "Call history", icon: PhoneCall },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/finance", label: "Finance", icon: Wallet },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { restaurant, workspace, role } = useRestaurant();
  const [mobileOpen, setMobileOpen] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const adminQuery = useQuery({
    queryKey: ["is-platform-admin"],
    queryFn: () => getIsPlatformAdmin(),
    staleTime: 60_000,
    retry: false,
  });

  const bannerQuery = useQuery({
    queryKey: ["platform-banner"],
    queryFn: () => getPlatformBanner(),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const [returningToAdmin, setReturningToAdmin] = useState(false);
  const adminReturnAssertion =
    typeof window !== "undefined"
      ? window.sessionStorage.getItem("dineline_admin_return_assertion")
      : null;

  async function backToAdminPortal() {
    if (!adminReturnAssertion || returningToAdmin) return;
    setReturningToAdmin(true);
    try {
      const { tokenHash } = await adminReturnToPlatform({
        data: { assertion: adminReturnAssertion },
      });
      await supabase.auth.signOut({ scope: "local" });
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "magiclink",
      });
      if (error) throw new Error(error.message);
      window.sessionStorage.removeItem("dineline_admin_return_assertion");
      await queryClient.cancelQueries();
      queryClient.clear();
      window.location.assign("/platform/restaurants");
    } catch {
      window.sessionStorage.removeItem("dineline_admin_return_assertion");
      await navigate({ to: "/auth", search: { mode: "sign-in" } });
    } finally {
      setReturningToAdmin(false);
    }
  }

  async function signOut() {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("dineline_admin_return_assertion");
    }
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", search: { mode: "sign-in" }, replace: true });
  }

  const nav = (
    <>
      <div className="px-5 pb-7 pt-6">
        <Brand inverse />
      </div>
      <div className="mx-4 mb-6 rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-3.5">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-sidebar-accent text-sidebar-accent-foreground">
            <Store className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-sidebar-foreground">
              {restaurant?.name}
            </p>
            <p className="mt-0.5 text-xs capitalize text-sidebar-foreground/60">{role} account</p>
          </div>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Restaurant navigation">
        {navigation
          // Finance is for the owner only.
          .filter((item) => item.to !== "/finance" || role === "owner")
          .map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              activeOptions={{ exact: true }}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{
                className: "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm",
              }}
            >
              <Icon className="size-[18px]" />
              {label}
              {to === "/reservations" && <NavPlanLockIcon service="reservations" />}
              {to === "/website" && <NavPlanLockIcon service="website_widget" />}
            </Link>
          ))}
        {adminQuery.data && (
          <Link
            to="/platform"
            onClick={() => setMobileOpen(false)}
            className="mt-2 flex items-center gap-3 rounded-xl border border-sidebar-border px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <ShieldCheck className="size-[18px] text-primary" />
            Platform Admin
          </Link>
        )}
      </nav>
      <div className="p-4">
        <div className="mb-4 rounded-2xl bg-sidebar-accent/60 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-sidebar-foreground/75">
            <span
              className={cn(
                "size-2 rounded-full",
                restaurant?.ai_paused ? "bg-warning" : "bg-success",
              )}
            />
            {restaurant?.is_live
              ? restaurant.ai_paused
                ? "Receptionist paused"
                : "Receptionist live"
              : "Setup mode"}
          </div>
          <Link
            to="/receptionist"
            className="mt-3 flex items-center justify-between text-sm font-semibold text-sidebar-foreground"
          >
            Test a call <ChevronRight className="size-4" />
          </Link>
        </div>
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <div className="flex size-9 items-center justify-center rounded-full bg-sidebar-accent text-xs font-bold uppercase text-sidebar-accent-foreground">
            {workspace?.profile?.display_name?.slice(0, 2) || "DL"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-sidebar-foreground">
              {workspace?.profile?.display_name || "Restaurant team"}
            </p>
            <button
              onClick={signOut}
              className="mt-0.5 inline-flex items-center gap-1 text-xs text-sidebar-foreground/55 hover:text-sidebar-foreground"
            >
              <LogOut className="size-3" /> Sign out
            </button>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-sidebar lg:flex">
        {nav}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            className="absolute inset-0 bg-foreground/30"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative flex h-full w-[min(19rem,88vw)] flex-col bg-sidebar shadow-2xl">
            <button
              className="absolute right-4 top-6 z-10 text-sidebar-foreground"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            >
              <X />
            </button>
            {nav}
          </aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu />
            </Button>
            <div className="lg:hidden">
              <Brand />
            </div>
            <p className="hidden text-sm text-muted-foreground lg:block">
              Restaurant workspace <span className="mx-2 text-border">/</span>{" "}
              <span className="font-medium text-foreground">{restaurant?.name}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            {adminReturnAssertion && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={returningToAdmin}
                onClick={() => void backToAdminPortal()}
                className="gap-1.5 rounded-full border-primary/40 text-primary hover:bg-primary/10"
              >
                <ShieldCheck className="size-4" />
                {returningToAdmin ? "Returning…" : "Back to Admin Portal"}
              </Button>
            )}
            <LiveNotifications />
          </div>
        </header>
        {bannerQuery.data?.message && (
          <p
            role="status"
            className="border-b bg-warning/20 px-4 py-2.5 text-sm text-warning-foreground sm:px-6 lg:px-8"
          >
            {bannerQuery.data.message}
          </p>
        )}
        <main className="p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        {eyebrow && (
          <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.16em] text-primary">
            {eyebrow}
          </p>
        )}
        <h1 className="text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">{title}</h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
