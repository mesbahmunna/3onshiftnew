import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { SavedPreference } from "@/lib/notification-events";

export type SavedNotification = { id: string; event_key: string; title: string; body: string; link: string; read_at: string | null; created_at: string };

export const notificationKeys = {
  list: (restaurantId: string | undefined, limit: number) => ["notifications", restaurantId, "list", limit] as const,
  unread: (restaurantId: string | undefined) => ["notifications", restaurantId, "unread"] as const,
  preferences: (restaurantId: string | undefined) => ["notification-preferences", restaurantId] as const,
  all: (restaurantId: string | undefined) => ["notifications", restaurantId] as const,
};

export function useNotificationList(restaurantId: string | undefined, userId: string | undefined, limit: number) {
  return useQuery({
    queryKey: notificationKeys.list(restaurantId, limit),
    enabled: Boolean(restaurantId && userId),
    queryFn: async (): Promise<SavedNotification[]> => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, event_key, title, body, link, read_at, created_at")
        .eq("restaurant_id", restaurantId!)
        .eq("user_id", userId!)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

export function useUnreadCount(restaurantId: string | undefined, userId: string | undefined) {
  return useQuery({
    queryKey: notificationKeys.unread(restaurantId),
    enabled: Boolean(restaurantId && userId),
    queryFn: async () => {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId!)
        .eq("user_id", userId!)
        .is("read_at", null);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
  });
}

export function useNotificationPreferences(restaurantId: string | undefined, userId: string | undefined) {
  return useQuery({
    queryKey: notificationKeys.preferences(restaurantId),
    enabled: Boolean(restaurantId && userId),
    queryFn: async (): Promise<SavedPreference[]> => {
      const { data, error } = await supabase
        .from("notification_preferences")
        .select("event_key, in_app, email, sound")
        .eq("restaurant_id", restaurantId!)
        .eq("user_id", userId!);
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

export async function markNotificationsRead(restaurantId: string, userId: string, id?: string) {
  let query = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("restaurant_id", restaurantId).eq("user_id", userId).is("read_at", null);
  if (id) query = query.eq("id", id);
  const { error } = await query;
  if (error) throw new Error(error.message);
}
