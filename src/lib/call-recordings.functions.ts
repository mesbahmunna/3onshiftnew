import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { recordingIsExpired } from "./call-recording-rules";

const recordingInput = z.object({ recordingId: z.string().uuid() });
const GONE = "This recording is no longer available.";

/** A short-lived private link to one recording, only for people who belong to its restaurant. */
export const getCallRecordingUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(recordingInput)
  .handler(async ({ data, context }) => {
    // Read as the signed-in person: the access rules return the entry only for their own restaurants.
    const { data: recording } = await context.supabase.from("call_recordings").select("status, storage_path, expires_at").eq("id", data.recordingId).maybeSingle();
    if (!recording || recording.status !== "ready" || !recording.storage_path || recordingIsExpired(recording.expires_at, Date.now())) throw new Error(GONE);
    const { signedRecordingUrl } = await import("./call-recordings.server");
    return { url: await signedRecordingUrl(recording.storage_path) };
  });

/** Deletes one recording for good. Owners only. */
export const deleteCallRecording = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(recordingInput)
  .handler(async ({ data, context }) => {
    const { data: recording } = await context.supabase.from("call_recordings").select("restaurant_id").eq("id", data.recordingId).maybeSingle();
    if (!recording) throw new Error(GONE);
    const { data: isOwner } = await context.supabase.rpc("has_restaurant_role", { _restaurant_id: recording.restaurant_id, _roles: ["owner"] });
    if (isOwner !== true) throw new Error("Only the restaurant owner can delete a recording.");
    const { removeRecording } = await import("./call-recordings.server");
    await removeRecording(data.recordingId);
    return { deleted: true };
  });
