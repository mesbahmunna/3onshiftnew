import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Banknote, CheckCircle2, Clock, ExternalLink, LoaderCircle } from "lucide-react";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { paymentsEnvFromToken, type PayoutState } from "@/lib/payout-rules";
import { getPayoutStatus, openPayoutDashboard, startPayoutSetup } from "@/lib/payouts.functions";

const environment = paymentsEnvFromToken(import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"]);

const copy: Record<PayoutState, { title: string; body: string; action: string | null }> = {
  not_started: {
    title: "Not set up yet",
    body: "Add your business and bank details on a secure Stripe page. It usually takes about ten minutes, and you'll need your ABN, a photo ID and your bank's BSB and account number.",
    action: "Set up payouts",
  },
  incomplete: {
    title: "Setup not finished",
    body: "Your details are saved up to where you stopped. Continue to finish the remaining questions.",
    action: "Continue setup",
  },
  action_needed: {
    title: "More information needed",
    body: "Stripe needs a few more details before it can pay your bank account.",
    action: "Add missing details",
  },
  in_review: {
    title: "Being checked",
    body: "Stripe is checking your details. This is usually quick but can take a couple of business days. Nothing more is needed from you right now.",
    action: null,
  },
  ready: {
    title: "Payout account verified",
    body: "Stripe has verified your restaurant and can pay your bank account.",
    action: null,
  },
};

export function PayoutSetup() {
  const { restaurant, role } = useRestaurant();
  const restaurantId = restaurant?.id;
  const isOwner = role === "owner";
  const start = useServerFn(startPayoutSetup);
  const dashboard = useServerFn(openPayoutDashboard);
  const [busy, setBusy] = useState<"setup" | "dashboard" | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  // Keep settings open and retain a link if the browser blocks the new tab.
  const [stripeLink, setStripeLink] = useState<string | null>(null);
  const feedbackRef = useRef<HTMLParagraphElement>(null);
  const query = useQuery({
    queryKey: ["payout-status", restaurantId, environment],
    queryFn: () => {
      if (!restaurantId || !environment) throw new Error("Payout setup isn't available here yet.");
      return getPayoutStatus({ data: { restaurantId, environment } });
    },
    enabled: Boolean(restaurantId) && environment !== null,
  });
  const { refetch } = query;

  // Re-check when the owner comes back to the workspace.
  useEffect(() => {
    const onFocus = () => void refetch();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refetch]);

  useEffect(() => {
    if (!blocked && !stripeLink) return;
    feedbackRef.current?.focus({ preventScroll: true });
    feedbackRef.current?.scrollIntoView({ block: "nearest" });
  }, [blocked, stripeLink]);

  async function open(kind: "setup" | "dashboard") {
    if (!restaurantId || !environment || busy !== null) return;
    setBusy(kind);
    setBlocked(null);
    setStripeLink(null);
    try {
      const result = await (kind === "setup" ? start : dashboard)({
        data: { restaurantId, environment },
      });
      if ("error" in result) {
        setBlocked(result.error);
        return;
      }
      setStripeLink(result.url);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      setBlocked(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(null);
      void refetch();
    }
  }

  if (!restaurantId || environment === null) {
    return (
      <p className="rounded-2xl border border-dashed p-5 text-sm leading-6 text-muted-foreground">
        Payout setup isn't available here yet. 3onShift has to finish switching on live payments first.
      </p>
    );
  }
  if (query.isPending) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" /> Checking your payout account…
      </p>
    );
  }
  if (query.isError) {
    return (
      <div className="space-y-3 text-sm">
        <p className="text-destructive">We couldn't load your payout account.</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const status = query.data;
  const text = copy[status.state];
  const Icon =
    status.state === "ready" ? CheckCircle2 : status.state === "in_review" ? Clock : status.state === "action_needed" ? AlertTriangle : Banknote;

  return (
    <div className="space-y-5 text-sm leading-6">
      <p className="text-muted-foreground">
        Connect your restaurant's bank account so money from online order payments can be paid straight to you.
        Stripe, 3onShift's payment provider, collects and checks your details. 3onShift never sees your ID or full
        bank number.
      </p>
      {environment === "sandbox" && (
        <p className="rounded-xl border border-dashed px-4 py-3 text-muted-foreground">
          Test mode: this is a practice account. Use Stripe's test details, not your real bank account. No real money moves.
        </p>
      )}

      <section className="rounded-2xl border p-5" aria-label="Payout account status">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
          <Icon className={status.state === "ready" ? "mt-0.5 size-5 shrink-0 text-primary" : "mt-0.5 size-5 shrink-0 text-muted-foreground"} />
          <div className="min-w-0 space-y-1">
            <h3 className="font-sans text-base font-semibold">{text.title}</h3>
            <p>{text.body}</p>
            {status.state === "action_needed" && (
              <p className="text-muted-foreground">
                {status.outstanding} {status.outstanding === 1 ? "item" : "items"} outstanding.
              </p>
            )}
            {status.bankLast4 && <p className="text-muted-foreground">Bank account ending {status.bankLast4}</p>}
            {status.checkedAt && (
              <p className="text-xs text-muted-foreground">
                {status.stale ? "Couldn't refresh just now. Last checked " : "Last checked "}
                {formatDateTime(status.checkedAt)}
              </p>
            )}
          </div>
        </div>

        {blocked && (
          <p ref={feedbackRef} role="alert" tabIndex={-1} className="mt-4 rounded-xl bg-muted px-4 py-3">
            {blocked}
          </p>
        )}
        {stripeLink && (
          <p ref={feedbackRef} role="status" tabIndex={-1} className="mt-4 rounded-xl bg-muted px-4 py-3">
            {" "}
            <a href={stripeLink} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4">
              Open Stripe in a new tab
            </a>
          </p>
        )}
        {isOwner ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {text.action && (
              <Button onClick={() => void open("setup")} disabled={busy !== null}>
                {busy === "setup" ? <LoaderCircle className="animate-spin" /> : <ExternalLink />} {busy === "setup" ? "Opening Stripe…" : text.action}
              </Button>
            )}
            {status.state !== "not_started" && status.state !== "incomplete" && (
              <Button variant="outline" onClick={() => void open("dashboard")} disabled={busy !== null}>
                {busy === "dashboard" ? <LoaderCircle className="animate-spin" /> : <ExternalLink />} {busy === "dashboard" ? "Opening Stripe…" : "View payouts and bank details"}
              </Button>
            )}
            {status.state !== "not_started" && (
              <Button variant="ghost" onClick={() => void refetch()} disabled={query.isFetching}>
                {query.isFetching && <LoaderCircle className="animate-spin" />} Check again
              </Button>
            )}
          </div>
        ) : (
          <p className="mt-4 text-muted-foreground">Only the restaurant owner can set up or change payouts.</p>
        )}
      </section>

      <p className="rounded-xl bg-muted px-4 py-3 text-muted-foreground">
        Online payment for guest orders isn't switched on yet, so no money will arrive until 3onShift turns it on.
        Setting up now means your account is ready when it does.
      </p>
    </div>
  );
}
