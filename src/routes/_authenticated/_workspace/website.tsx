import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import { PageHeading } from "@/components/app-shell";
import { AdminWebsiteEmbedPanel } from "@/components/admin-website-embed-panel";
import { useRestaurant } from "@/components/restaurant-provider";
import { getIsPlatformAdmin } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/_workspace/website")({
  head: () => ({
    meta: [
      { title: "Website integration | 3onShift" },
      {
        name: "description",
        content: "Website integration settings managed by your 3onShift administrator.",
      },
    ],
  }),
  component: WebsiteIntegrationPage,
});

function WebsiteIntegrationPage() {
  const { restaurant } = useRestaurant();
  const r = restaurant!;
  const adminQuery = useQuery({
    queryKey: ["is-platform-admin"],
    queryFn: () => getIsPlatformAdmin(),
    staleTime: 60_000,
    retry: false,
  });

  if (adminQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" />
        Loading…
      </div>
    );
  }

  if (!adminQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeading
          eyebrow="Website"
          title="Website integration"
          description="Your website chat widget and booking embed are managed by your account administrator."
        />
        <div className="flex items-start gap-3 rounded-3xl border bg-card p-6 text-sm">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <p className="font-semibold">Managed by your administrator</p>
            <p className="mt-1 text-muted-foreground">
              Embed scripts and widget installation codes are available to platform administrators
              only. Please contact your support team if you need updates on your website.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeading
        eyebrow="Admin-only"
        title="Website integration"
        description="Copy whitelabel website chat/voice widget and reservation booking embeds."
      />
      <AdminWebsiteEmbedPanel
        restaurantId={r.id}
        slug={r.slug}
        reservationsEnabled={r.reservations_enabled}
        aiPaused={r.ai_paused}
        bookingColor={r.reservation_color}
      />
    </div>
  );
}
