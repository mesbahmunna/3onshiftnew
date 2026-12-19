import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/payout-return")({
  validateSearch: (search: Record<string, unknown>) => ({
    state: search["state"] === "expired" ? ("expired" as const) : ("done" as const),
  }),
  head: () => ({
    meta: [
      { title: "Payout setup | 3onShift" },
      { name: "description", content: "Return to 3onShift after adding your restaurant's payout details." },
      { property: "og:title", content: "Payout setup | 3onShift" },
      { property: "og:description", content: "Return to 3onShift after adding your restaurant's payout details." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PayoutReturn,
});

function PayoutReturn() {
  const { state } = Route.useSearch();
  const expired = state === "expired";
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      {expired ? (
        <RotateCcw className="size-10 text-muted-foreground" />
      ) : (
        <CheckCircle2 className="size-10 text-primary" />
      )}
      <h1 className="text-2xl font-semibold">
        {expired ? "That setup link has expired" : "Thanks, your details were sent"}
      </h1>
      <p className="text-sm leading-6 text-muted-foreground">
        {expired
          ? "Go back to 3onShift and press Continue setup to pick up where you left off."
          : "You can close this tab. 3onShift will show whether anything else is needed once the check finishes."}
      </p>
      <Button asChild>
        <Link to="/settings" search={{ tab: "payments" }}>
          Back to 3onShift
        </Link>
      </Button>
    </main>
  );
}
