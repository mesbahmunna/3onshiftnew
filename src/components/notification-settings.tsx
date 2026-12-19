import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { notificationKeys, useNotificationPreferences } from "@/hooks/use-notifications";
import { supabase } from "@/integrations/supabase/client";
import { channelsFor, groupedEvents, type NotificationChannels, type NotificationEvent } from "@/lib/notification-events";
import { sendTestNotification } from "@/lib/notifications.functions";

const CHANNELS: { key: keyof NotificationChannels; label: string }[] = [
  { key: "in_app", label: "In app" },
  { key: "email", label: "Email" },
  { key: "sound", label: "Sound" },
];

export function NotificationSettings() {
  const { restaurant, workspace, role } = useRestaurant();
  const restaurantId = restaurant?.id;
  const userId = workspace?.profile?.id;
  const queryClient = useQueryClient();
  const preferences = useNotificationPreferences(restaurantId, userId);
  const saved = preferences.data ?? [];
  const testFn = useServerFn(sendTestNotification);

  const save = useMutation({
    mutationFn: async (rows: { event: NotificationEvent; channels: NotificationChannels }[]) => {
      if (!restaurantId || !userId) throw new Error("Not signed in");
      const { error } = await supabase.from("notification_preferences").upsert(
        rows.map((row) => ({ user_id: userId, restaurant_id: restaurantId, event_key: row.event.key, ...row.channels, updated_at: new Date().toISOString() })),
        { onConflict: "user_id,restaurant_id,event_key" },
      );
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.preferences(restaurantId) }),
    onError: () => toast.error("Your choice was not saved. Try again."),
  });
  const reset = useMutation({
    mutationFn: async () => {
      if (!restaurantId || !userId) throw new Error("Not signed in");
      const { error } = await supabase.from("notification_preferences").delete().eq("restaurant_id", restaurantId).eq("user_id", userId);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: notificationKeys.preferences(restaurantId) });
      toast.success("Back to the recommended settings");
    },
    onError: () => toast.error("Could not reset. Try again."),
  });
  const test = useMutation({
    mutationFn: () => testFn({ data: { restaurantId: restaurantId! } }),
    onSuccess: () => toast.success("Test sent. It appears on the bell."),
    onError: () => toast.error("The test could not be sent. Try again."),
  });

  if (preferences.isLoading) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Loading your choices…</p>;
  if (preferences.error) return <p className="text-sm text-destructive">Your notification choices could not be loaded. Refresh the page to try again.</p>;

  const groups = groupedEvents(role);
  const setGroup = (events: NotificationEvent[], value: boolean) =>
    save.mutate(events.map((event) => ({ event, channels: { ...channelsFor(event.key, saved), in_app: value, sound: value && channelsFor(event.key, saved).sound } })));

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        These choices are yours only; each team member sets their own.{role === "staff" ? " Payout, number and team alerts go to owners." : ""}
      </p>
      <p role="note" className="rounded-xl border bg-muted/50 px-4 py-3 text-sm">
        Email alerts go to the address you sign in with. Order, booking and callback alerts also go to your restaurant's notification email while an owner has Email switched on for them.
      </p>
      {groups.map((entry) => (
        <section key={entry.group} aria-labelledby={`notify-${entry.group}`}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 id={`notify-${entry.group}`} className="text-base font-semibold">{entry.label}</h3>
            </div>
            <div className="flex gap-1">
              <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => setGroup(entry.events, true)}>Turn all on</Button>
              <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => setGroup(entry.events, false)}>Turn all off</Button>
            </div>
          </div>
          <div className="overflow-x-auto rounded-2xl border">
            <table className="w-full min-w-[30rem] text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 font-medium">Event</th>
                  {CHANNELS.map((channel) => <th key={channel.key} scope="col" className="w-20 px-2 py-2.5 text-center font-medium">{channel.label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {entry.events.map((event) => {
                  const channels = channelsFor(event.key, saved);
                  return (
                    <tr key={event.key}>
                      <th scope="row" className="px-4 py-3 text-left font-normal">
                        <span className="block font-medium">{event.label}</span>
                        <span className="block text-xs text-muted-foreground">{event.description}</span>
                      </th>
                      {CHANNELS.map((channel) => (
                        <td key={channel.key} className="px-2 py-3 text-center">
                          <Switch
                            checked={channels[channel.key]}
                            disabled={save.isPending || (channel.key === "sound" && !channels.in_app)}
                            aria-label={`${event.label}: ${channel.label}`}
                            onCheckedChange={(value) => save.mutate([{ event, channels: { ...channels, [channel.key]: value, ...(channel.key === "in_app" && !value ? { sound: false } : {}) } }])}
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={test.isPending || !restaurantId} onClick={() => test.mutate()}>
          {test.isPending && <LoaderCircle className="size-4 animate-spin" />} Send me a test
        </Button>
        <Button type="button" variant="ghost" disabled={reset.isPending || saved.length === 0} onClick={() => reset.mutate()}>Reset to recommended</Button>
      </div>
    </div>
  );
}
