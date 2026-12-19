import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const sendTestNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ restaurantId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: member, error } = await context.supabase.rpc("has_restaurant_role", { _restaurant_id: data.restaurantId, _roles: ["owner", "staff"] });
    if (error || !member) throw new Error("You don't have access to this restaurant");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: insertError } = await supabaseAdmin.from("notifications").insert({
      restaurant_id: data.restaurantId,
      user_id: context.userId,
      event_key: "test",
      title: "Test notification",
      body: "This is how alerts appear in 3onShift.",
      link: "/notifications",
    });
    if (insertError) throw new Error("The test notification could not be sent");
    return { ok: true };
  });
