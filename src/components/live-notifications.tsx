import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Bell, CalendarDays, CheckCheck, ClipboardList, Landmark, PhoneCall, Users, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { markNotificationsRead, notificationKeys, useNotificationList, useNotificationPreferences, useUnreadCount } from "@/hooks/use-notifications";
import { supabase } from "@/integrations/supabase/client";
import { formatDateTime } from "@/lib/format";
import { channelsFor, eventGroup, type NotificationGroup, type SavedPreference } from "@/lib/notification-events";
import { getNotificationSoundEnabled, playNotificationChime, setNotificationSoundEnabled } from "@/lib/notification-sound";
import { cn } from "@/lib/utils";

export const NOTIFICATION_ICONS: Record<NotificationGroup, typeof Bell> = {
  orders: ClipboardList,
  reservations: CalendarDays,
  calls: PhoneCall,
  phone: PhoneCall,
  payouts: Landmark,
  team: Users,
};
const REFRESH_KEYS: Partial<Record<NotificationGroup, string>> = { orders: "orders", reservations: "reservations", calls: "calls" };

export function notificationIcon(eventKey: string) {
  const group = eventGroup(eventKey);
  return group ? NOTIFICATION_ICONS[group] : Bell;
}

export function LiveNotifications() {
  const { restaurant, workspace } = useRestaurant();
  const restaurantId = restaurant?.id;
  const userId = workspace?.profile?.id;
  const timezone = restaurant?.timezone ?? "Australia/Melbourne";
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => getNotificationSoundEnabled());
  const soundOnRef = useRef(soundOn);
  const list = useNotificationList(restaurantId, userId, 15);
  const unread = useUnreadCount(restaurantId, userId);
  const preferences = useNotificationPreferences(restaurantId, userId);
  const preferencesRef = useRef<SavedPreference[]>([]);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);
  useEffect(() => {
    preferencesRef.current = preferences.data ?? [];
  }, [preferences.data]);

  useEffect(() => {
    if (!restaurantId || !userId) return;
    const channel = supabase
      .channel(`notifications-${userId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (payload) => {
        const row = payload.new as { restaurant_id?: string; event_key?: string; title?: string; body?: string };
        if (row.restaurant_id !== restaurantId) return;
        void queryClient.invalidateQueries({ queryKey: notificationKeys.all(restaurantId) });
        const group = row.event_key ? eventGroup(row.event_key) : null;
        const refresh = group ? REFRESH_KEYS[group] : undefined;
        if (refresh) void queryClient.invalidateQueries({ queryKey: [refresh, restaurantId] });
        const wantsSound = row.event_key === "test" || channelsFor(row.event_key ?? "", preferencesRef.current).sound;
        if (soundOnRef.current && wantsSound) playNotificationChime();
        toast.message(row.title ?? "New notification", row.body ? { description: row.body } : {});
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, restaurantId, userId]);

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setNotificationSoundEnabled(next);
    if (next) {
      playNotificationChime();
      toast.success("Notification sound turned on");
    } else {
      toast.message("Notification sound turned off");
    }
  }

  async function markRead(id?: string) {
    if (!restaurantId || !userId) return;
    try {
      await markNotificationsRead(restaurantId, userId, id);
      await queryClient.invalidateQueries({ queryKey: notificationKeys.all(restaurantId) });
    } catch {
      toast.error("Could not mark as read. Try again.");
    }
  }

  const items = list.data ?? [];
  const unreadCount = unread.data ?? 0;

  return (
    <div className="flex items-center gap-1.5">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={toggleSound}
        aria-label={soundOn ? "Turn notification sound off" : "Turn notification sound on"}
        aria-pressed={soundOn}
        className="h-9 gap-1.5 rounded-full px-3 text-xs text-muted-foreground hover:text-foreground"
      >
        {soundOn ? <Volume2 className="size-4 text-primary" /> : <VolumeX className="size-4" />}
        <span className="hidden sm:inline">{soundOn ? "Sound on" : "Sound off"}</span>
      </Button>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="icon" className="relative size-9 rounded-full" aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ""}`}>
            <Bell className="size-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 rounded-2xl p-0">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Notifications</p>
              <p className="text-xs text-muted-foreground">{unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}</p>
            </div>
            {unreadCount > 0 && (
              <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => void markRead()} aria-label="Mark all notifications as read" title="Mark all read">
                <CheckCheck className="size-4" />
              </Button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">New orders, reservations and callbacks will appear here, even if you were away.</div>
          ) : (
            <ul className="max-h-80 divide-y overflow-y-auto">
              {items.map((item) => {
                const Icon = notificationIcon(item.event_key);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        if (!item.read_at) void markRead(item.id);
                        void navigate({ href: item.link.startsWith("/") ? item.link : "/notifications" });
                      }}
                      className={cn("flex w-full items-start gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-muted/60", !item.read_at && "bg-primary/5")}
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium">{item.title}</span>
                          {!item.read_at && <span className="size-2 shrink-0 rounded-full bg-primary" />}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.body}</span>
                        <span className="mt-1 block text-[11px] text-muted-foreground/80">{formatDateTime(item.created_at, timezone)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex items-center justify-between border-t px-4 py-2.5 text-xs font-medium">
            <Link to="/notifications" onClick={() => setOpen(false)} className="text-primary underline-offset-4 hover:underline">See all</Link>
            <Link to="/settings" search={{ tab: "notifications" }} onClick={() => setOpen(false)} className="text-muted-foreground underline-offset-4 hover:underline">Choose what you receive</Link>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
