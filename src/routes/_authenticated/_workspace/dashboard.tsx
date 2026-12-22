import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardList,
  PhoneCall,
  Receipt,
  Settings,
  Wallet,
} from "lucide-react";
import { PageHeading } from "@/components/app-shell";
import { useRestaurant } from "@/components/restaurant-provider";
import { useServiceRealtime } from "@/hooks/use-service-realtime";
import { formatMoneyTotals, formatStripeFeeBreakdown } from "@/lib/finance-rules";
import { getRestaurantFinance } from "@/lib/finance.functions";
import { paymentsEnvFromToken } from "@/lib/payout-rules";
import { getCalls, getOrders, getReservations } from "@/lib/service.functions";
import { getMenu } from "@/lib/menu.functions";
import { formatAud, formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/_workspace/dashboard")({
  head: () => ({
    meta: [
      { title: "Restaurant overview | 3onShift" },
      {
        name: "description",
        content:
          "See today’s AI receptionist calls, live orders, reservations and restaurant setup status.",
      },
      { property: "og:title", content: "Your restaurant at a glance | 3onShift" },
      {
        property: "og:description",
        content: "Live orders, reservations, calls and AI receptionist controls.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

const paymentEnvironment = paymentsEnvFromToken(import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"]);

function DashboardPage() {
  const { restaurant, role } = useRestaurant();
  const id = restaurant!.id;
  const isOwner = role === "owner";
  useServiceRealtime(id);
  const orders = useQuery({
    queryKey: ["orders", id],
    queryFn: () => getOrders({ data: { restaurantId: id } }),
  });
  const reservations = useQuery({
    queryKey: ["reservations", id],
    queryFn: () => getReservations({ data: { restaurantId: id } }),
  });
  const calls = useQuery({
    queryKey: ["calls", id],
    queryFn: () => getCalls({ data: { restaurantId: id } }),
  });
  const menu = useQuery({
    queryKey: ["menu", id],
    queryFn: () => getMenu({ data: { restaurantId: id } }),
  });
  const finance = useQuery({
    queryKey: ["finance", id, paymentEnvironment, "30d"],
    queryFn: () => {
      if (!paymentEnvironment) throw new Error("Payments aren't available yet.");
      return getRestaurantFinance({
        data: { restaurantId: id, environment: paymentEnvironment, period: "30d" },
      });
    },
    enabled: isOwner && paymentEnvironment !== null,
  });
  const activeOrders =
    orders.data?.filter((order) => !["completed", "cancelled"].includes(order.status)) ?? [];
  const upcoming =
    reservations.data?.filter(
      (reservation) =>
        reservation.status === "confirmed" && new Date(reservation.reservation_start) >= new Date(),
    ) ?? [];
  const pendingRequests =
    reservations.data?.filter((reservation) => reservation.status === "pending").length ?? 0;
  const todayCalls =
    calls.data?.filter(
      (call) => new Date(call.started_at).toDateString() === new Date().toDateString(),
    ).length ?? 0;
  const stats = [
    {
      label: "Active orders",
      value: activeOrders.length,
      note: `${activeOrders.filter((order) => order.status === "new").length} waiting to be accepted`,
      icon: ClipboardList,
      to: "/orders",
    },
    {
      label: "Upcoming tables",
      value: upcoming.length,
      note: `${upcoming.reduce((sum, item) => sum + item.party_size, 0)} guests expected${pendingRequests ? ` · ${pendingRequests} awaiting approval` : ""}`,
      icon: CalendarDays,
      to: "/reservations",
    },
    {
      label: "Calls today",
      value: todayCalls,
      note: "Test and live conversations",
      icon: PhoneCall,
      to: "/calls",
    },
    {
      label: "Menu items",
      value: menu.data?.items.length ?? 0,
      note: `${menu.data?.items.filter((item) => item.sold_out).length ?? 0} currently sold out`,
      icon: BookOpen,
      to: "/menu",
    },
  ] as const;
  return (
    <>
      <PageHeading
        eyebrow={
          restaurant!.is_live
            ? restaurant!.ai_paused
              ? "Receptionist paused"
              : "Taking calls"
            : "Setup & testing"
        }
        title={`Good service, ${restaurant!.name}.`}
        description="Here’s what’s happening across your restaurant right now."
        actions={
          <Button asChild>
            <Link to="/orders">
              <ClipboardList /> Live orders
            </Link>
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, note, icon: Icon, to }) => (
          <Link
            to={to}
            key={label}
            className="rounded-3xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                <Icon className="size-4.5" />
              </span>
              <ArrowRight className="size-4 text-muted-foreground" />
            </div>
            <p className="mt-5 font-display text-4xl font-semibold">{value}</p>
            <p className="mt-1 text-sm font-semibold">{label}</p>
            <p className="mt-1 text-xs text-muted-foreground">{note}</p>
          </Link>
        ))}
      </div>
      {isOwner && paymentEnvironment !== null && (
        <section
          aria-label="Online sales and Stripe summary"
          className="mt-6 rounded-3xl border bg-card p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex size-9 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                <Wallet className="size-4" />
              </span>
              <div>
                <h2 className="font-sans text-base font-semibold">
                  Online sales &amp; Stripe fees (Last 30 days
                  {paymentEnvironment === "sandbox" ? " · Test mode" : ""})
                </h2>
                <p className="text-xs text-muted-foreground">
                  {finance.data
                    ? `${finance.data.salesSummary.count} paid online ${finance.data.salesSummary.count === 1 ? "order" : "orders"} reported by Stripe`
                    : "Reading figures from Stripe…"}
                </p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link to="/finance">
                <Receipt className="size-3.5" />
                Full finance <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border bg-background p-4">
              <p className="text-xs font-medium text-muted-foreground">Total sales (gross)</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight">
                {formatMoneyTotals(finance.data?.salesSummary.gross)}
              </p>
            </div>
            <div className="rounded-2xl border bg-background p-4">
              <p className="text-xs font-medium text-muted-foreground">Stripe fees charged</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight">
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
            <div className="rounded-2xl border bg-background p-4">
              <p className="text-xs font-medium text-muted-foreground">You receive (net)</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-primary">
                {formatMoneyTotals(finance.data?.salesSummary.net)}
              </p>
            </div>
          </div>
        </section>
      )}
      {restaurant!.onboarding_step < 4 && (
        <div className="mt-6 flex flex-col justify-between gap-4 rounded-3xl border bg-accent/45 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-sans text-base font-semibold">Your guided setup is waiting</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Finish step {restaurant!.onboarding_step} of 4 before going live.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link to="/onboarding">
              Continue setup <ArrowRight />
            </Link>
          </Button>
        </div>
      )}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <section className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-semibold">Latest orders</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                New phone and website orders appear automatically.
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/orders">
                View all <ArrowRight />
              </Link>
            </Button>
          </div>
          {orders.data?.length ? (
            <div className="space-y-3">
              {orders.data.slice(0, 5).map((order) => (
                <Link
                  to="/orders"
                  key={order.id}
                  className="flex items-center gap-4 rounded-2xl border p-4 hover:bg-muted/50"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl bg-muted">
                    <ClipboardList className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{order.customer_name}</p>
                      <p className="text-sm font-semibold">{formatAud(order.total_cents)}</p>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {order.order_number} · {order.order_type} · {order.items.length} item lines
                    </p>
                  </div>
                  <span className="rounded-full bg-accent px-2.5 py-1 text-[10px] font-bold uppercase text-accent-foreground">
                    {order.status}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <Empty
              icon={ClipboardList}
              title="No orders yet"
              text="Incoming phone, web call, and web chat orders will appear here automatically."
              to="/orders"
              action="Open live orders"
            />
          )}
        </section>
        <div className="space-y-6">
          <section className="rounded-3xl border bg-sidebar p-6 text-sidebar-foreground shadow-sm">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-sidebar-accent">
              <PhoneCall />
            </span>
            <h2 className="mt-5 text-2xl font-semibold">Call &amp; chat logs</h2>
            <p className="mt-2 text-sm leading-6 text-sidebar-foreground/60">
              Listen to call recordings, read transcripts, and review customer interactions.
            </p>
            <Button asChild variant="secondary" className="mt-5 w-full">
              <Link to="/calls">
                View call &amp; chat history <ArrowRight />
              </Link>
            </Button>
          </section>
          <section className="rounded-3xl border bg-card p-6 shadow-sm">
            <h2 className="text-xl font-semibold">Quick actions</h2>
            <div className="mt-4 space-y-2">
              {[
                { to: "/menu", label: "Update menu or sold-out items", icon: BookOpen },
                { to: "/reservations", label: "Add a table reservation", icon: CalendarDays },
                { to: "/settings", label: "Review service settings", icon: Settings },
              ].map(({ to, label, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  className="flex items-center gap-3 rounded-xl p-3 text-sm font-medium hover:bg-muted"
                >
                  <Icon className="size-4 text-primary" />
                  {label}
                  <ArrowRight className="ml-auto size-3.5 text-muted-foreground" />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
      <section className="mt-6 rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-2xl font-semibold">Next reservations</h2>
          <Button asChild variant="ghost" size="sm">
            <Link to="/reservations">
              View diary <ArrowRight />
            </Link>
          </Button>
        </div>
        {upcoming.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {upcoming.slice(0, 3).map((reservation) => (
              <div key={reservation.id} className="rounded-2xl bg-muted p-4">
                <p className="text-sm font-semibold">
                  {reservation.customer_name} · {reservation.party_size} guests
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatDateTime(reservation.reservation_start, restaurant!.timezone)}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl bg-muted p-5 text-sm text-muted-foreground">
            No upcoming bookings. Confirmed phone reservations will appear here.
          </p>
        )}
      </section>
    </>
  );
}
function Empty({
  icon: Icon,
  title,
  text,
  to,
  action,
}: {
  icon: typeof ClipboardList;
  title: string;
  text: string;
  to: string;
  action: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed py-10 text-center">
      <Icon className="mx-auto size-6 text-muted-foreground" />
      <h3 className="mt-3 font-sans text-sm font-semibold">{title}</h3>
      <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-muted-foreground">{text}</p>
      <Button asChild variant="outline" size="sm" className="mt-4">
        <Link to={to}>{action}</Link>
      </Button>
    </div>
  );
}
