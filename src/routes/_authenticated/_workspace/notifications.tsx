import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCheck, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { PageHeading } from "@/components/app-shell";
import { notificationIcon } from "@/components/live-notifications";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { markNotificationsRead, notificationKeys, useNotificationList } from "@/hooks/use-notifications";
import { formatDateTime } from "@/lib/format";
import { eventGroup, groupedEvents, NOTIFICATION_GROUP_LABELS, type NotificationGroup } from "@/lib/notification-events";
import { cn } from "@/lib/utils";

const PAGE = 50;
const GROUPS = Object.keys(NOTIFICATION_GROUP_LABELS) as NotificationGroup[];

export const Route = createFileRoute("/_authenticated/_workspace/notifications")({
  validateSearch: (search: Record<string, unknown>): { show?: "unread"; type?: NotificationGroup } => {
    const type = GROUPS.find((group) => group === search["type"]);
    return { ...(search["show"] === "unread" ? { show: "unread" as const } : {}), ...(type ? { type } : {}) };
  },
  head: () => ({
    meta: [
      { title: "Notifications | 3onShift" },
      { name: "description", content: "Every alert for your restaurant: orders, reservations, callbacks, phone and payouts." },
      { property: "og:title", content: "3onShift notifications" },
      { property: "og:description", content: "Every alert for your restaurant in one list." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { show, type } = Route.useSearch();
  const { restaurant, workspace, role } = useRestaurant();
  const restaurantId = restaurant?.id;
  const userId = workspace?.profile?.id;
  const [limit, setLimit] = useState(PAGE);
  const list = useNotificationList(restaurantId, userId, limit);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const all = list.data ?? [];
  const items = all.filter((item) => (show !== "unread" || !item.read_at) && (!type || eventGroup(item.event_key) === type));
  const hasUnread = all.some((item) => !item.read_at);

  async function markRead(id?: string) {
    if (!restaurantId || !userId) return;
    try {
      await markNotificationsRead(restaurantId, userId, id);
      await queryClient.invalidateQueries({ queryKey: notificationKeys.all(restaurantId) });
    } catch {
      toast.error("Could not mark as read. Try again.");
    }
  }

  const chip = "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors";
  const active = "border-primary bg-primary text-primary-foreground";
  const idle = "bg-card text-muted-foreground hover:text-foreground";

  return (
    <>
      <PageHeading eyebrow="Your restaurant" title="Notifications" description="Everything that happened, including while you were away." />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link to="/notifications" search={type ? { type } : {}} className={cn(chip, show !== "unread" ? active : idle)}>All</Link>
        <Link to="/notifications" search={{ show: "unread", ...(type ? { type } : {}) }} className={cn(chip, show === "unread" ? active : idle)}>Unread</Link>
        <span className="mx-1 h-5 w-px bg-border" />
        <Link to="/notifications" search={show ? { show } : {}} className={cn(chip, !type ? active : idle)}>Every type</Link>
        {groupedEvents(role).map((entry) => (
          <Link key={entry.group} to="/notifications" search={{ ...(show ? { show } : {}), type: entry.group }} className={cn(chip, type === entry.group ? active : idle)}>
            {entry.label}
          </Link>
        ))}
        <div className="ml-auto flex items-center gap-2">
          {hasUnread && (
            <Button variant="outline" size="sm" onClick={() => void markRead()}>
              <CheckCheck className="size-4" /> Mark all read
            </Button>
          )}
          <Button asChild variant="ghost" size="sm">
            <Link to="/settings" search={{ tab: "notifications" }}>Choose what you receive</Link>
          </Button>
        </div>
      </div>

      <div className="max-w-4xl rounded-3xl border bg-card shadow-sm">
        {list.isLoading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Loading notifications…</div>
        ) : list.error ? (
          <p className="p-8 text-sm text-destructive">Notifications could not be loaded. Refresh the page to try again.</p>
        ) : items.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">{all.length === 0 ? "No notifications yet. New orders, reservations and callbacks will be listed here." : "Nothing matches these filters."}</p>
        ) : (
          <ul className="divide-y">
            {items.map((item) => {
              const Icon = notificationIcon(item.event_key);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.read_at) void markRead(item.id);
                      void navigate({ href: item.link.startsWith("/") ? item.link : "/notifications" });
                    }}
                    className={cn("flex w-full items-start gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/60", !item.read_at && "bg-primary/5")}
                  >
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><Icon className="size-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="font-medium">{item.title}</span>
                        {!item.read_at && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase text-primary-foreground">New</span>}
                      </span>
                      {item.body && <span className="mt-0.5 block text-sm text-muted-foreground">{item.body}</span>}
                      <span className="mt-1 block text-xs text-muted-foreground/80">{formatDateTime(item.created_at, restaurant?.timezone)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {all.length >= limit && (
        <Button variant="outline" className="mt-4" onClick={() => setLimit((value) => value + PAGE)}>Show older</Button>
      )}
    </>
  );
}
