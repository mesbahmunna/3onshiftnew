// Saving, serving and deleting call recordings. Server only: the audio bucket and its entries are never written from the browser.
import {
  RECORDING_BUCKET,
  RECORDING_LINK_SECONDS,
  RECORDING_MAX_ATTEMPTS,
  RECORDING_MAX_BYTES,
  recordingExpiry,
  recordingStoragePath,
} from "./call-recording-rules";

type RecordingRow = { id: string; call_id: string; restaurant_id: string; provider_recording_id: string; storage_path: string | null; status: string; attempts: number };
const ROW = "id, call_id, restaurant_id, provider_recording_id, storage_path, status, attempts";

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

/** Copies one finished recording into private storage, then removes the provider's copy. */
async function storeRecording(row: RecordingRow): Promise<"saved" | "failed"> {
  const db = await admin();
  const { fetchRecordingAudio, deleteProviderRecording } = await import("./twilio.server");
  const path = recordingStoragePath(row.restaurant_id, row.call_id, row.provider_recording_id);
  try {
    const audio = await fetchRecordingAudio(row.provider_recording_id, RECORDING_MAX_BYTES);
    const { error: uploadError } = await db.storage.from(RECORDING_BUCKET).upload(path, audio, { contentType: "audio/mpeg", upsert: true });
    if (uploadError) throw new Error(uploadError.message);
    const { error } = await db.from("call_recordings").update({ status: "ready", storage_path: path }).eq("id", row.id);
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error("Could not save a call recording", error instanceof Error ? error.message : error);
    await db.from("call_recordings").update({ status: "failed", attempts: row.attempts + 1 }).eq("id", row.id);
    return "failed";
  }
  await deleteProviderRecording(row.provider_recording_id);
  return "saved";
}

/** Handles the provider's "recording finished" notice. Safe to receive more than once for the same recording. */
export async function saveFinishedRecording(input: { callSid: string; recordingSid: string; durationSeconds: number | null }): Promise<"saved" | "ignored" | "failed"> {
  const db = await admin();
  const { data: call } = await db.from("calls").select("id, restaurant_id, started_at").eq("provider_call_id", input.callSid).eq("access_source", "phone").maybeSingle();
  if (!call) return "ignored";
  const { data: restaurant } = await db.from("restaurants").select("call_recording_retention_days").eq("id", call.restaurant_id).maybeSingle();
  if (!restaurant) return "ignored";
  const { error } = await db.from("call_recordings").upsert(
    {
      call_id: call.id,
      restaurant_id: call.restaurant_id,
      provider_recording_id: input.recordingSid,
      duration_seconds: input.durationSeconds,
      expires_at: recordingExpiry(new Date(call.started_at).getTime(), restaurant.call_recording_retention_days).toISOString(),
    },
    { onConflict: "provider_recording_id", ignoreDuplicates: true },
  );
  if (error) {
    console.error("Could not note a call recording", error.message);
    return "failed";
  }
  const { data: row } = await db.from("call_recordings").select(ROW).eq("provider_recording_id", input.recordingSid).maybeSingle();
  if (!row) return "failed";
  return row.status === "ready" ? "saved" : storeRecording(row);
}

export async function signedRecordingUrl(storagePath: string): Promise<string> {
  const db = await admin();
  const { data, error } = await db.storage.from(RECORDING_BUCKET).createSignedUrl(storagePath, RECORDING_LINK_SECONDS);
  if (error || !data) throw new Error("This recording could not be opened. Try again.");
  return data.signedUrl;
}

/** Removes the audio first, then its entry, so an entry never points at audio that still exists unnoticed. */
async function removeRows(rows: Pick<RecordingRow, "id" | "storage_path" | "status" | "provider_recording_id">[]): Promise<number> {
  if (!rows.length) return 0;
  const db = await admin();
  const paths = rows.flatMap((row) => (row.storage_path ? [row.storage_path] : []));
  if (paths.length) {
    const { error } = await db.storage.from(RECORDING_BUCKET).remove(paths);
    if (error) throw new Error(error.message);
  }
  // Audio that never reached our storage may still sit with the provider.
  const { deleteProviderRecording } = await import("./twilio.server");
  for (const row of rows) if (row.status !== "ready") await deleteProviderRecording(row.provider_recording_id);
  const { error } = await db.from("call_recordings").delete().in("id", rows.map((row) => row.id));
  if (error) throw new Error(error.message);
  return rows.length;
}

export async function removeRecording(recordingId: string): Promise<void> {
  const db = await admin();
  const { data } = await db.from("call_recordings").select(ROW).eq("id", recordingId).maybeSingle();
  if (data) await removeRows([data]);
}

export async function removeRestaurantRecordings(restaurantId: string): Promise<number> {
  const db = await admin();
  let removed = 0;
  for (let batch = 0; batch < 50; batch++) {
    const { data, error } = await db.from("call_recordings").select(ROW).eq("restaurant_id", restaurantId).order("id").limit(200);
    if (error) throw new Error(error.message);
    if (!data.length) break;
    removed += await removeRows(data);
  }
  return removed;
}

/** Deletes recordings past their keep-for date. `nowIso` comes from the caller so a retried run deletes the same set. */
export async function deleteExpiredRecordings(nowIso: string): Promise<{ deleted: number }> {
  const db = await admin();
  let deleted = 0;
  for (let batch = 0; batch < 10; batch++) {
    const { data, error } = await db.from("call_recordings").select(ROW).lte("expires_at", nowIso).order("expires_at").limit(200);
    if (error) throw new Error(error.message);
    if (!data.length) break;
    deleted += await removeRows(data);
  }
  return { deleted };
}

/** Tries again to save recordings whose first save failed. */
export async function retryUnsavedRecordings(): Promise<{ saved: number; stillFailing: number }> {
  const db = await admin();
  const { data, error } = await db.from("call_recordings").select(ROW).neq("status", "ready").lt("attempts", RECORDING_MAX_ATTEMPTS).order("created_at").limit(10);
  if (error) throw new Error(error.message);
  let saved = 0;
  for (const row of data) if ((await storeRecording(row)) === "saved") saved += 1;
  return { saved, stillFailing: data.length - saved };
}
