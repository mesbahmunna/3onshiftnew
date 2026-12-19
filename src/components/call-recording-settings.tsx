import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useRestaurant } from "@/components/restaurant-provider";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { RECORDING_NOTICE, RECORDING_RETENTION_CHOICES, normaliseRetentionDays, type RecordingRetentionDays } from "@/lib/call-recording-rules";
import { updateRestaurant } from "@/lib/workspace.functions";

/** Settings → Phone: the owner's switch for recording AI phone calls and how long recordings are kept. */
export function CallRecordingSettings() {
  const { restaurant, role, refresh } = useRestaurant();
  const updateFn = useServerFn(updateRestaurant);
  const save = useMutation({
    mutationFn: (patch: { call_recording_enabled?: boolean; call_recording_retention_days?: RecordingRetentionDays }) => updateFn({ data: { restaurantId: restaurant!.id, ...patch } }),
    onSuccess: async (_, patch) => {
      await refresh();
      toast.success(patch.call_recording_enabled === true ? "Calls will be recorded" : patch.call_recording_enabled === false ? "Call recording turned off" : "Saved");
    },
    onError: () => toast.error("That change was not saved. Try again."),
  });
  if (!restaurant) return null;
  const isOwner = role === "owner";
  const days = normaliseRetentionDays(restaurant.call_recording_retention_days);

  return (
    <section aria-labelledby="call-recording" className="mt-10 border-t pt-8">
      <h3 id="call-recording" className="text-xl font-semibold">Call recording</h3>
      <div className="mt-4 flex items-start justify-between gap-4 rounded-2xl border p-4">
        <div>
          <Label htmlFor="record-calls" className="text-base font-medium">Record calls</Label>
          <p className="mt-1 text-sm text-muted-foreground">
            Records the part of each phone call your AI receptionist answers, so you can listen back in Call history. Recording stops when a call is handed over to your staff. Test calls and website calls are not recorded.
          </p>
        </div>
        <Switch id="record-calls" checked={restaurant.call_recording_enabled} disabled={!isOwner || save.isPending} onCheckedChange={(value) => save.mutate({ call_recording_enabled: value })} />
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        While recording is on, callers first hear: <span className="font-medium text-foreground">“{RECORDING_NOTICE}”</span> Your greeting follows exactly as you wrote it.
      </p>
      <fieldset className="mt-6" disabled={!isOwner || save.isPending}>
        <legend className="text-sm font-semibold">Keep recordings for</legend>
        <RadioGroup className="mt-3 flex flex-wrap gap-6" value={String(days)} onValueChange={(value) => save.mutate({ call_recording_retention_days: normaliseRetentionDays(Number(value)) })}>
          {RECORDING_RETENTION_CHOICES.map((choice) => (
            <div key={choice} className="flex items-center gap-2">
              <RadioGroupItem id={`keep-${choice}`} value={String(choice)} />
              <Label htmlFor={`keep-${choice}`}>{choice} days</Label>
            </div>
          ))}
        </RadioGroup>
        <p className="mt-3 text-sm text-muted-foreground">Recordings are deleted automatically after this time. A change applies to calls recorded from now on.</p>
      </fieldset>
      {!isOwner && <p className="mt-3 text-sm text-muted-foreground">Only the restaurant owner can change call recording.</p>}
    </section>
  );
}
