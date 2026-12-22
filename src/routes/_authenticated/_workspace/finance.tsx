import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  CircleCheck,
  Hourglass,
  Landmark,
  LoaderCircle,
  Percent,
  Receipt,
  Wallet,
} from "lucide-react";
import { PageHeading } from "@/components/app-shell";
import { PayoutSetup } from "@/components/payout-setup";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import {
  FINANCE_PERIODS,
  type FinancePeriod,
  type PayoutStatus,
  PERIOD_LABELS,
  formatMoneyTotals,
  formatStripeFeeBreakdown,
  nextPayout,
  paidOutTotal,
  parsePeriod,
} from "@/lib/finance-rules";
import { getRestaurantFinance } from "@/lib/finance.functions";
import { formatMoney } from "@/lib/format";
import { paymentsEnvFromToken } from "@/lib/payout-rules";
import { cn } from "@/lib/utils";

const environment = paymentsEnvFromToken(import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"]);

export const Route = createFileRoute("/_authenticated/_workspace/finance")({
  validateSearch: (search: Record<string, unknown>): { period?: FinancePeriod } => {
    const period = parsePeriod(search["period"]);
    return period === "30d" ? {} : { period };
  },
  head: () => ({
    meta: [
      { title: "Finance | 3onShift" },
      {
        name: "description",
        content: "See your restaurant's balance and the payouts sent to your bank account.",
      },
      { property: "og:title", content: "Finance | 3onShift" },
      { property: "og:description", content: "Balance and bank payouts for your restaurant." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FinancePage,
});

const statusCopy: Record<PayoutStatus, { label: string; className: string }> = {
  paid: { label: "Paid", className: "bg-primary/10 text-primary" },
  on_the_way: { label: "On the way", className: "bg-secondary text-secondary-foreground" },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive" },
  cancelled: { label: "Cancelled", className: "bg-muted text-muted-foreground" },
};

function day(value: string, timezone: string) {
  return new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: timezone,
  }).format(new Date(value));
}

function FinancePage() {
  const { restaurant, role } = useRestaurant();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const period = search.period ?? "30d";
  const restaurantId = restaurant!.id;
  const timezone = restaurant!.timezone;
  const isOwner = role === "owner";
  const query = useQuery({
    queryKey: ["finance", restaurantId, environment, period],
    queryFn: () => {
      if (!environment) throw new Error("Payments aren't available here yet.");
      return getRestaurantFinance({ data: { restaurantId, environment, period } });
    },
    enabled: isOwner && environment !== null,
  });

  const heading = (
    <PageHeading
      eyebrow="Money"
      title="Finance"
      description="Your balance with Stripe and the payouts sent to your restaurant's bank account."
      actions={
        isOwner && environment ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Period">
            {FINANCE_PERIODS.map((option) => (
              <Button
                key={option}
                size="sm"
                variant={option === period ? "default" : "outline"}
                aria-pressed={option === period}
                onClick={() =>
                  void navigate({ to: ".", search: option === "30d" ? {} : { period: option } })
                }
              >
                {PERIOD_LABELS[option]}
              </Button>
            ))}
          </div>
        ) : undefined
      }
    />
  );

  if (!isOwner) {
    return (
      <>
        {heading}
        <p className="rounded-2xl border border-dashed bg-card p-6 text-sm leading-6 text-muted-foreground">
          Only the restaurant owner can see finance.
        </p>
      </>
    );
  }
  if (environment === null) {
    return (
      <>
        {heading}
        <p className="rounded-2xl border border-dashed bg-card p-6 text-sm leading-6 text-muted-foreground">
          Finance isn't available here yet. 3onShift has to finish switching on payments first.
        </p>
      </>
    );
  }
  if (query.isPending) {
    return (
      <>
        {heading}
        <LoaderCircle
          className="mx-auto my-20 animate-spin text-primary"
          aria-label="Loading finance"
        />
      </>
    );
  }
  if (query.isError) {
    return (
      <>
        {heading}
        <div className="space-y-3 rounded-2xl border bg-card p-6 text-sm">
          <p className="text-destructive">We couldn't load your finance details.</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      </>
    );
  }

  const { account, balance, payouts, salesSummary, charges, error } = query.data;
  const upcoming = nextPayout(payouts);
  const hasAccount = account.state !== "not_started";
  const salesCards = [
    {
      label: "Total sales (gross)",
      value: formatMoneyTotals(salesSummary.gross),
      hint: `${salesSummary.count} paid online ${salesSummary.count === 1 ? "order" : "orders"}`,
      icon: Receipt,
    },
    {
      label: "Stripe fees charged",
      value: formatMoneyTotals(salesSummary.stripeFee),
      hint: formatStripeFeeBreakdown(
        salesSummary.processingFee,
        salesSummary.taxFee,
        salesSummary.gross,
        salesSummary.stripeFee,
      ),
      icon: Percent,
    },
    {
      label: "You receive (net)",
      value: formatMoneyTotals(salesSummary.net),
      hint: "Total sales minus Stripe fees",
      icon: Wallet,
    },
  ];
  const cards = [
    {
      label: "Available",
      value: formatMoneyTotals(balance?.available),
      hint: "Ready for your next payout",
      icon: Wallet,
    },
    {
      label: "On the way",
      value: formatMoneyTotals(balance?.pending),
      hint: "Paid by guests, still clearing",
      icon: Hourglass,
    },
    {
      label: "Paid out",
      value: balance ? formatMoneyTotals(paidOutTotal(payouts)) : "—",
      hint: PERIOD_LABELS[period],
      icon: CircleCheck,
    },
    {
      label: "Next payout",
      value: upcoming ? formatMoney(upcoming.cents, upcoming.currency) : "None scheduled",
      hint: upcoming ? `Arrives ${day(upcoming.arrivesAt, timezone)}` : "Nothing is on its way",
      icon: CalendarClock,
    },
  ];

  return (
    <>
      {heading}
      <div className="space-y-6">
        {environment === "sandbox" && (
          <p className="rounded-xl border border-dashed bg-card px-4 py-3 text-sm text-muted-foreground">
            Test mode: these are practice figures. No real money moves.
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-muted px-4 py-3 text-sm">
            {error}
          </p>
        )}

        <section aria-label="Online sales and Stripe fees" className="grid gap-4 sm:grid-cols-3">
          {salesCards.map(({ label, value, hint, icon: Icon }) => (
            <div key={label} className="rounded-2xl border bg-card p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-muted-foreground">{label}</p>
                <Icon className="size-4 shrink-0 text-primary" />
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
            </div>
          ))}
        </section>

        {salesSummary.heldNet.length > 0 && account.state !== "ready" && (
          <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
            {formatMoneyTotals(salesSummary.heldNet)} net is held in 3onShift&apos;s Stripe account
            until your restaurant&apos;s payout bank account is connected and verified below.
          </p>
        )}

        {hasAccount ? (
          <>
            <section aria-label="Balance" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map(({ label, value, hint, icon: Icon }) => (
                <div key={label} className="rounded-2xl border bg-card p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-muted-foreground">{label}</p>
                    <Icon className="size-4 shrink-0 text-primary" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
                </div>
              ))}
            </section>

            <section aria-labelledby="payouts-heading" className="rounded-2xl border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
                <h2 id="payouts-heading" className="font-sans text-base font-semibold">
                  Payouts to your bank
                </h2>
                <p className="text-xs text-muted-foreground">{PERIOD_LABELS[period]}</p>
              </div>
              {payouts.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <span className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                    <Landmark className="size-5" />
                  </span>
                  <p className="mt-4 font-sans text-sm font-semibold">No payouts in this period</p>
                  <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-foreground">
                    Payouts appear here once guests pay for orders online and Stripe sends the money
                    to your bank.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[36rem] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Sent</th>
                        <th className="px-5 py-3 font-semibold">Amount</th>
                        <th className="px-5 py-3 font-semibold">Status</th>
                        <th className="px-5 py-3 font-semibold">Arrives</th>
                        <th className="px-5 py-3 font-semibold">Bank</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payouts.map((payout) => (
                        <tr key={payout.id} className="border-t">
                          <td className="px-5 py-3">{day(payout.createdAt, timezone)}</td>
                          <td className="px-5 py-3 font-medium">
                            {formatMoney(payout.cents, payout.currency)}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-1 text-xs font-semibold",
                                statusCopy[payout.status].className,
                              )}
                            >
                              {statusCopy[payout.status].label}
                            </span>
                            {payout.failure && (
                              <p className="mt-1 text-xs text-destructive">{payout.failure}</p>
                            )}
                          </td>
                          <td className="px-5 py-3">{day(payout.arrivesAt, timezone)}</td>
                          <td className="px-5 py-3 text-muted-foreground">
                            {account.bankLast4 ? `Ending ${account.bankLast4}` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : (
          <p className="rounded-2xl border border-dashed bg-card p-6 text-sm leading-6 text-muted-foreground">
            Your direct payout balance and bank transfers will show here once your payout account is
            set up below.
          </p>
        )}

        <section aria-labelledby="paid-orders-heading" className="rounded-2xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
            <h2 id="paid-orders-heading" className="font-sans text-base font-semibold">
              Paid online orders
            </h2>
            <p className="text-xs text-muted-foreground">{PERIOD_LABELS[period]}</p>
          </div>
          {charges.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-muted-foreground">
              No paid online orders in this period yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Order</th>
                    <th className="px-5 py-3 font-semibold">Customer</th>
                    <th className="px-5 py-3 font-semibold">Total sale</th>
                    <th className="px-5 py-3 font-semibold">Stripe fee</th>
                    <th className="px-5 py-3 font-semibold">You receive</th>
                    <th className="px-5 py-3 font-semibold">Paid</th>
                    <th className="px-5 py-3 font-semibold">Settlement</th>
                  </tr>
                </thead>
                <tbody>
                  {charges.map((charge) => (
                    <tr key={charge.orderId} className="border-t">
                      <td className="px-5 py-3 font-medium">{charge.orderNumber}</td>
                      <td className="px-5 py-3">{charge.customerName}</td>
                      <td className="px-5 py-3">
                        {formatMoney(charge.grossCents, charge.currency)}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        <span className="font-medium text-foreground">
                          −{formatMoney(charge.stripeFeeCents, charge.currency)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {formatMoney(charge.processingFeeCents, charge.currency)} fee
                          {charge.taxFeeCents > 0
                            ? ` + ${formatMoney(charge.taxFeeCents, charge.currency)} GST`
                            : ""}
                          {charge.cardCountry ? ` · ${charge.cardCountry} card` : ""}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-semibold text-primary">
                        {formatMoney(charge.netCents, charge.currency)}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {day(charge.paidAt, timezone)}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {charge.settlementTarget === "restaurant_payout"
                          ? "Direct to payout account"
                          : "Held by 3onShift"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section
          aria-labelledby="payout-account-heading"
          className="rounded-2xl border bg-card p-6"
        >
          <h2 id="payout-account-heading" className="mb-4 font-sans text-base font-semibold">
            Payout account
          </h2>
          <PayoutSetup />
          <p className="mt-4 text-xs text-muted-foreground">
            You can also manage this in{" "}
            <Link
              to="/settings"
              search={{ tab: "payments" }}
              className="font-medium underline underline-offset-4"
            >
              Settings → Payments
            </Link>
            .
          </p>
        </section>
      </div>
    </>
  );
}
