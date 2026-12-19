import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const createVoiceAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: restaurant, error: restaurantError } = await context.supabase.from("restaurants").select("id").eq("id", data.restaurantId).single();
    if (restaurantError) throw new Error("You do not have access to this restaurant");
    const { data: call, error: callError } = await context.supabase.from("calls").insert({ restaurant_id: data.restaurantId, direction: "test", outcome: "in_progress", access_source: "browser" }).select("id").single();
    if (callError) throw new Error(callError.message);
    const random = new Uint8Array(32);
    crypto.getRandomValues(random);
    const token = Array.from(random, (byte) => byte.toString(16).padStart(2, "0")).join("");
    const tokenHash = await sha256(token);
    const { error } = await context.supabase.from("voice_access_tokens").insert({
      token_hash: tokenHash,
      user_id: context.userId,
      restaurant_id: data.restaurantId,
      call_id: call.id,
      expires_at: new Date(Date.now() + 90_000).toISOString(),
    });
    if (error) throw new Error(error.message);
    return { token };
  });
