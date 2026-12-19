import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Lock } from "lucide-react";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import {
  SUBSCRIPTION_PLANS,
  evaluatePackageAccess,
  getPlanById,
  parsePlanId,
  type SubscriptionService,
} from "@/lib/subscription-rules";
import { cn } from "@/lib/utils";

const CAPABILITIES: ReadonlyArray<{
  label: string;
  description: string;
  service: SubscriptionService | "shared";
}> = [
  {
    label: "Restaurant details, opening hours & menu",
    description: "Manage venue details, trading hours, PDF/photo menu extraction, and live item availability.",
    service: "shared",
  },
  {
    label: "AI phone receptionist, orders & phone setup",
    description: "24/7 voice call handling, validated pickup & delivery orders, and kitchen tickets.",
    service: "phone_orders",
  },
  {
    label: "Website Chat & Talk Widget",
    description: "Floating AI chat & voice ordering widget embedded on your website.",
    service: "website_widget",
  },
  {
    label: "Table reservations & website booking embed",
    description: "Inline reservation calendar, capacity rules, and guest self-service changes.",
    service: "reservations",
  },
];

export function SubscriptionPanel() {
  const { restaurant } = useRestaurant();
  const auRegion = useResolvedRegion("au");
  const packageId = restaurant?.packageId ?? parsePlanId(restaurant?.package);
  const currentPlan = packageId ? getPlanById(packageId) : null;
  const currentPrice = packageId ? auRegion.plans[packageId] : null;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border bg-muted/30 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Assigned package</p>
            <h3 className="mt-1 text-2xl font-semibold">
              {currentPlan ? currentPlan.name : "Standard transition access"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {currentPlan
                ? currentPlan.tagline
                : "Your restaurant keeps existing working access while 3onShift assigns a package."}
            </p>
          </div>
          {currentPrice && (
            <div className="text-left sm:text-right">
              <p className="font-display text-2xl font-semibold text-foreground">{currentPrice.formatted}/mo</p>
              <p className="text-xs text-muted-foreground">{auRegion.taxLabel} · managed by 3onShift</p>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-xs text-muted-foreground">
            Billing and package updates are handled directly with our team.
          </p>
          <Button asChild size="sm" className="rounded-full">
            <Link to="/contact" search={{ topic: "general" }}>
              Contact us to upgrade or change <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="text-sm font-semibold">Included services</h4>
        <ul className="divide-y rounded-2xl border">
          {CAPABILITIES.map((cap) => {
            const included =
              cap.service === "shared"
                ? true
                : evaluatePackageAccess(packageId, cap.service).allowed;
            return (
              <li key={cap.label} className="flex items-start justify-between gap-4 p-4">
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full",
                      included
                        ? "bg-success/15 text-success"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {included ? <Check className="size-4" /> : <Lock className="size-3.5" />}
                  </span>
                  <div>
                    <p className={cn("text-sm font-medium", !included && "text-muted-foreground")}>
                      {cap.label}
                    </p>
                    <p className="text-xs text-muted-foreground">{cap.description}</p>
                  </div>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                    included
                      ? "bg-success/15 text-success"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {included ? "Included" : "Locked"}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isCurrent = plan.id === packageId;
          const pricing = auRegion.plans[plan.id];
          return (
            <div
              key={plan.id}
              className={cn(
                "rounded-2xl border p-4",
                isCurrent ? "border-primary bg-primary/5" : "bg-card",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{plan.name}</p>
                {isCurrent && (
                  <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-primary-foreground">
                    Current
                  </span>
                )}
              </div>
              <p className="mt-1 text-lg font-semibold">{pricing.formatted}/mo</p>
              <p className="mt-1 text-xs text-muted-foreground">{plan.tagline}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
