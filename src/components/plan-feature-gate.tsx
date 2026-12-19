import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRestaurant } from "@/components/restaurant-provider";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import {
  evaluatePackageAccess,
  parsePlanId,
  requiredPlanForService,
  type SubscriptionService,
  upgradePromptForService,
} from "@/lib/subscription-rules";
import { cn } from "@/lib/utils";

/** Checks access strictly against the restaurant's admin-assigned package. */
export function useServiceGate(service: SubscriptionService) {
  const { restaurant } = useRestaurant();
  const auRegion = useResolvedRegion("au");
  const packageId = restaurant?.packageId ?? parsePlanId(restaurant?.package);
  const decision = evaluatePackageAccess(packageId, service);
  const requiredPlanId = requiredPlanForService(service).id;
  const liveCents = auRegion.plans[requiredPlanId].cents;
  const prompt = upgradePromptForService(decision, service, liveCents);
  return {
    allowed: decision.allowed,
    decision,
    prompt,
  };
}

export function PlanUpgradeBanner({
  service,
  className,
}: {
  service: SubscriptionService;
  className?: string;
}) {
  const { role } = useRestaurant();
  const { allowed, prompt } = useServiceGate(service);
  if (allowed || !prompt) return null;

  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/30 bg-primary/5 px-5 py-4",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Lock className="size-4" />
        </span>
        <div>
          <p className="text-sm font-semibold text-foreground">{prompt.title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{prompt.message}</p>
        </div>
      </div>
      {role === "owner" ? (
        <Button asChild size="sm" className="rounded-full">
          <Link to="/contact" search={{ topic: "general" }}>
            Contact us <ArrowRight />
          </Link>
        </Button>
      ) : (
        <span className="rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
          Ask your restaurant owner to contact us
        </span>
      )}
    </div>
  );
}

/**
 * Visible-but-locked gate for higher-tier tools on lower pricing plans.
 * Never hides higher-plan tools — shows the UI cleanly disabled with an upgrade prompt.
 */
export function PlanFeatureGate({
  service,
  children,
  className,
}: {
  service: SubscriptionService;
  children: ReactNode;
  className?: string;
}) {
  const { allowed } = useServiceGate(service);

  if (allowed) {
    return <>{children}</>;
  }

  return (
    <div className={cn("space-y-4", className)}>
      <PlanUpgradeBanner service={service} />
      <div
        aria-disabled="true"
        className="pointer-events-none select-none opacity-60"
        // Prevent keyboard focus/submission inside locked higher-tier tools while keeping them visible.
        inert={true}
      >
        {children}
      </div>
    </div>
  );
}

export function NavPlanLockIcon({ service }: { service: SubscriptionService }) {
  const { allowed, prompt } = useServiceGate(service);
  if (allowed || !prompt) return null;
  return (
    <span
      title={prompt.title}
      aria-label={prompt.title}
      className="ml-auto inline-flex items-center rounded-full bg-sidebar-border/80 px-1.5 py-0.5 text-[10px] font-semibold text-sidebar-foreground/80"
    >
      <Lock className="size-3" />
    </span>
  );
}
