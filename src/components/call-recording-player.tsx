import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Play, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatRecordingLength } from "@/lib/call-recording-rules";
import {
  deleteCallRecording,
  getCallRecordingUrl,
  syncCallFromGhl,
} from "@/lib/call-recordings.functions";
import { formatDateTime } from "@/lib/format";

export type CallRecordingSummary = {
  id: string;
  status: string;
  duration_seconds: number | null;
  expires_at: string;
};
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

/** Play and delete controls for one call's recording. Audio is fetched through a private link only when Play is pressed. */
export function CallRecordingPlayer({
  recording,
  restaurantId,
  timezone,
  canDelete,
}: {
  recording: CallRecordingSummary;
  restaurantId: string;
  timezone: string;
  canDelete: boolean;
}) {
  const queryClient = useQueryClient();
  const getUrl = useServerFn(getCallRecordingUrl);
  const deleteFn = useServerFn(deleteCallRecording);
  const [url, setUrl] = useState<string | null>(null);
  const play = useMutation({
    mutationFn: () => getUrl({ data: { recordingId: recording.id } }),
    onSuccess: (result) => setUrl(result.url),
    onError: (error) => toast.error(message(error)),
  });
  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { recordingId: recording.id } }),
    onSuccess: async () => {
      setUrl(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["calls", restaurantId] }),
        queryClient.invalidateQueries({ queryKey: ["orders", restaurantId] }),
        queryClient.invalidateQueries({ queryKey: ["admin-activity"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-restaurant", restaurantId] }),
      ]);
      toast.success("Recording deleted");
    },
    onError: (error) => toast.error(message(error)),
  });

  if (recording.status === "saving")
    return (
      <p className="mt-4 text-sm text-muted-foreground">
        The recording of this call is being saved.
      </p>
    );
  if (recording.status !== "ready") return null;
  const length = formatRecordingLength(recording.duration_seconds);

  return (
    <div className="mt-4 rounded-xl border bg-muted/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {url ? (
          // A fresh link is requested if this one runs out before the audio is played.
          <audio
            controls
            autoPlay
            preload="auto"
            src={url}
            className="h-10 w-full max-w-md"
            onError={() => setUrl(null)}
          >
            <track kind="captions" />
          </audio>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={play.isPending}
            onClick={() => play.mutate()}
          >
            {play.isPending ? <LoaderCircle className="animate-spin" /> : <Play />}
            Play recording{length ? ` (${length})` : ""}
          </Button>
        )}
        {canDelete && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" disabled={remove.isPending}>
                <Trash2 />
                Delete recording
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this recording?</AlertDialogTitle>
                <AlertDialogDescription>
                  The audio is removed for good. The call and its summary stay in Call history.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it</AlertDialogCancel>
                <AlertDialogAction onClick={() => remove.mutate()}>
                  Delete recording
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Deleted automatically on {formatDateTime(recording.expires_at, timezone)}.
      </p>
    </div>
  );
}

/** Fetches the latest recording and conversation transcript for a synced call/chat log. */
export function SyncCallLogsButton({
  callId,
  restaurantId,
  purpose,
  variant = "outline",
  size = "sm",
}: {
  callId: string;
  restaurantId: string;
  purpose?: string | null;
  variant?: "outline" | "ghost" | "secondary";
  size?: "sm" | "default";
}) {
  const queryClient = useQueryClient();
  const syncFn = useServerFn(syncCallFromGhl);
  const sync = useMutation({
    mutationFn: () => syncFn({ data: { callId } }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["calls", restaurantId] }),
        queryClient.invalidateQueries({ queryKey: ["orders", restaurantId] }),
        queryClient.invalidateQueries({ queryKey: ["admin-activity"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-restaurant", restaurantId] }),
      ]);
      if (res.hasRecording && res.hasTranscript) {
        toast.success("Recording and transcript synced");
      } else if (res.hasRecording) {
        toast.success("Call recording synced");
      } else if (res.hasTranscript) {
        toast.success("Conversation transcript synced");
      } else {
        toast.message("Checked logs — recording or transcript is not ready yet");
      }
    },
    onError: (error) => toast.error(message(error)),
  });

  const label =
    purpose === "ghl_web_chat" ? "Fetch chat transcript" : "Fetch recording & transcript";

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={sync.isPending}
      onClick={() => sync.mutate()}
    >
      {sync.isPending ? (
        <LoaderCircle className="size-3.5 animate-spin" />
      ) : (
        <RefreshCw className="size-3.5" />
      )}
      {label}
    </Button>
  );
}
