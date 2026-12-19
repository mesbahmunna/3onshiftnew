import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const generateAgentPrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    // Row-level access decides who may see this restaurant; only then is its full detail loaded.
    const { data: allowed, error: accessError } = await context.supabase
      .from("restaurants")
      .select("id")
      .eq("id", data.restaurantId)
      .maybeSingle();
    if (accessError || !allowed) throw new Error("You do not have access to this restaurant");

    const { writeAgentPrompt } = await import("@/lib/agent-prompt.server");
    return writeAgentPrompt(data.restaurantId);
  });
