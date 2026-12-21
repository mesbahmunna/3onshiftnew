import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { recordingIsExpired } from "./call-recording-rules";

const recordingInput = z.object({ recordingId: z.string().uuid() });
const callSyncInput = z.object({ callId: z.string().uuid() });
const restaurantSyncInput = z.object({ restaurantId: z.string().uuid() });
const GONE = "This recording is no longer available.";

/** A short-lived private link to one recording, for restaurant members or platform admins. */
export const getCallRecordingUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(recordingInput)
  .handler(async ({ data, context }) => {
    const { readAdminLevel } = await import("./admin-audit.server");
    const isAdmin = Boolean(await readAdminLevel(context.userId));
    const client = isAdmin
      ? (await import("@/integrations/supabase/client.server")).supabaseAdmin
      : context.supabase;

    const { data: recording } = await client
      .from("call_recordings")
      .select("status, storage_path, external_url, expires_at")
      .eq("id", data.recordingId)
      .maybeSingle();
    if (
      !recording ||
      recording.status !== "ready" ||
      recordingIsExpired(recording.expires_at, Date.now())
    ) {
      throw new Error(GONE);
    }

    const { resolvePlayableRecordingUrl } = await import("./call-recordings.server");
    const url = await resolvePlayableRecordingUrl(recording);
    if (!url) throw new Error(GONE);
    return { url };
  });

/** Deletes one recording for good. Owners only. */
export const deleteCallRecording = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(recordingInput)
  .handler(async ({ data, context }) => {
    const { data: recording } = await context.supabase
      .from("call_recordings")
      .select("restaurant_id")
      .eq("id", data.recordingId)
      .maybeSingle();
    if (!recording) throw new Error(GONE);
    const { data: isOwner } = await context.supabase.rpc("has_restaurant_role", {
      _restaurant_id: recording.restaurant_id,
      _roles: ["owner"],
    });
    if (isOwner !== true) throw new Error("Only the restaurant owner can delete a recording.");
    const { removeRecording } = await import("./call-recordings.server");
    await removeRecording(data.recordingId);
    return { deleted: true };
  });

/** Checks whether on-demand recording & transcript sync is configured for a restaurant (whitelabeled). */
export const getCallLogSyncStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantSyncInput)
  .handler(async ({ data, context }) => {
    const { readAdminLevel } = await import("./admin-audit.server");
    const isAdmin = Boolean(await readAdminLevel(context.userId));
    if (!isAdmin) {
      const { data: isMember } = await context.supabase.rpc("has_restaurant_role", {
        _restaurant_id: data.restaurantId,
        _roles: ["owner", "staff"],
      });
      if (isMember !== true) {
        return { enabled: false };
      }
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .select("location_id, private_token_prefix")
      .eq("restaurant_id", data.restaurantId)
      .maybeSingle();

    return {
      enabled: Boolean(row?.location_id?.trim() && row?.private_token_prefix),
    };
  });

/** Fetches recording audio and chat/voice transcript for a call on demand. */
export const syncCallFromGhl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(callSyncInput)
  .handler(async ({ data, context }) => {
    const { readAdminLevel } = await import("./admin-audit.server");
    const isAdmin = Boolean(await readAdminLevel(context.userId));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: call } = await supabaseAdmin
      .from("calls")
      .select("id, restaurant_id")
      .eq("id", data.callId)
      .maybeSingle();
    if (!call) {
      throw new Error("Interaction log not found.");
    }

    if (!isAdmin) {
      const { data: isMember } = await context.supabase.rpc("has_restaurant_role", {
        _restaurant_id: call.restaurant_id,
        _roles: ["owner", "staff"],
      });
      if (isMember !== true) {
        throw new Error("You do not have access to this restaurant.");
      }
    }

    const { syncCallFromGhlRest } = await import("./ghl.server");
    return syncCallFromGhlRest(data.callId, { throwIfUnconfigured: true });
  });
