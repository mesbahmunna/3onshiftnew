import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardList, PhoneCall, Settings } from "lucide-react";
import { PageHeading } from "@/components/app-shell";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/_workspace/receptionist")({
  head: () => ({
    meta: [
      { title: "AI receptionist | 3onShift" },
      {
        name: "description",
        content: "Manage your AI receptionist status, live orders, and call & chat history.",
      },
    ],
  }),
  component: ReceptionistPage,
});

function ReceptionistPage() {
  const { restaurant } = useRestaurant();

  return (
    <>
      <PageHeading
        eyebrow="AI receptionist"
        title={restaurant?.receptionist_name || "AI receptionist"}
        description="Phone calls, web calls, and web chat orders flow directly into Live orders and Call & chat history."
      />
      <div className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
        <p className="text-sm leading-6 text-muted-foreground">
          Status:{" "}
          <strong className="text-foreground">
            {restaurant?.ai_paused ? "Paused" : restaurant?.is_live ? "Live" : "Setup mode"}
          </strong>
          . Review incoming orders or listen to recordings and transcripts below.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/orders">
              <ClipboardList className="size-4" /> View live orders
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/calls">
              <PhoneCall className="size-4" /> Call &amp; chat history
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/settings" search={{ tab: "voice" }}>
              <Settings className="size-4" /> Receptionist settings
            </Link>
          </Button>
        </div>
      </div>
    </>
  );
}
