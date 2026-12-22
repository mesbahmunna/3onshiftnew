import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const restaurantInput = z.object({ restaurantId: z.string().uuid() });

async function requireAdmin(userId: string): Promise<void> {
  const { requireAdminAccess } = await import("@/lib/admin-audit.server");
  await requireAdminAccess(userId, "support");
}

async function requireMemberOrAdmin(
  context: { supabase: SupabaseClient<Database>; userId: string },
  restaurantId: string,
): Promise<void> {
  const { readAdminLevel } = await import("@/lib/admin-audit.server");
  const adminLevel = await readAdminLevel(context.userId);
  if (adminLevel) return;

  const { data, error } = await context.supabase.rpc("has_restaurant_role", {
    _restaurant_id: restaurantId,
    _roles: ["owner", "staff"],
  });
  if (error || !data) {
    throw new Error("You do not have access to this restaurant.");
  }
}

export const getGhlIntegration = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: restaurant }, { data: row }, { data: menuItems }, { data: openHourRow }] =
      await Promise.all([
        supabaseAdmin
          .from("restaurants")
          .select("id, slug, name, receptionist_name, agent_prompt")
          .eq("id", data.restaurantId)
          .single(),
        supabaseAdmin
          .from("restaurant_ghl_integrations")
          .select(
            "restaurant_id, enabled, api_key_prefix, outbound_webhook_url, outbound_webhook_secret, send_twilio_sms, web_widget_id, web_widget_script_url, web_channel_mode, location_id, private_token_prefix, last_sync_at, last_sync_error, last_inbound_at, last_outbound_at, last_outbound_error, updated_at",
          )
          .eq("restaurant_id", data.restaurantId)
          .maybeSingle(),
        supabaseAdmin
          .from("menu_items")
          .select("id, name")
          .eq("restaurant_id", data.restaurantId)
          .eq("available", true)
          .eq("sold_out", false)
          .order("position")
          .limit(20),
        supabaseAdmin
          .from("opening_hours")
          .select("id")
          .eq("restaurant_id", data.restaurantId)
          .eq("is_closed", false)
          .limit(1)
          .maybeSingle(),
      ]);

    const itemIds = (menuItems ?? []).map((item) => item.id);
    const { data: optionGroups } =
      itemIds.length > 0
        ? await supabaseAdmin
            .from("menu_option_groups")
            .select("id, menu_item_id, required, minimum_choices")
            .in("menu_item_id", itemIds)
        : { data: [] };
    const groupIds = (optionGroups ?? []).map((g) => g.id);
    const { data: optionRows } =
      groupIds.length > 0
        ? await supabaseAdmin
            .from("menu_options")
            .select("option_group_id, name, available")
            .in("option_group_id", groupIds)
            .order("position")
        : { data: [] };

    const { pickSampleGhlDish } = await import("@/lib/ghl-curl");
    const sample = pickSampleGhlDish(menuItems ?? [], optionGroups ?? [], optionRows ?? []);

    const { normaliseGhlWebChannelMode, DEFAULT_GHL_WIDGET_SCRIPT_URL } =
      await import("@/lib/ghl-widget");

    return {
      slug: restaurant?.slug ?? "",
      restaurantName: restaurant?.name ?? "",
      receptionistName: restaurant?.receptionist_name ?? "Ella",
      agentPrompt: restaurant?.agent_prompt ?? "",
      sampleDishName: sample.dishName,
      sampleOptionNames: sample.optionNames,
      hasOpeningHours: Boolean(openHourRow),
      enabled: row?.enabled ?? false,
      hasApiKey: Boolean(row?.api_key_prefix),
      apiKeyPrefix: row?.api_key_prefix ?? "",
      outboundWebhookUrl: row?.outbound_webhook_url ?? "",
      hasWebhookSecret: Boolean(row?.outbound_webhook_secret),
      sendTwilioSms: row?.send_twilio_sms ?? false,
      webWidgetId: row?.web_widget_id ?? "",
      webWidgetScriptUrl: row?.web_widget_script_url ?? DEFAULT_GHL_WIDGET_SCRIPT_URL,
      webChannelMode: normaliseGhlWebChannelMode(row?.web_channel_mode),
      locationId: row?.location_id ?? "",
      hasPrivateToken: Boolean(row?.private_token_prefix),
      privateTokenPrefix: row?.private_token_prefix ?? "",
      lastSyncAt: row?.last_sync_at ?? null,
      lastSyncError: row?.last_sync_error ?? null,
      lastInboundAt: row?.last_inbound_at ?? null,
      lastOutboundAt: row?.last_outbound_at ?? null,
      lastOutboundError: row?.last_outbound_error ?? null,
    };
  });

export const getWebsiteGhlWidget = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    await requireMemberOrAdmin(context, data.restaurantId);
    const { getWebsiteWidgetStatusByRestaurantId } = await import("@/lib/ghl.server");
    return getWebsiteWidgetStatusByRestaurantId(data.restaurantId);
  });

export const saveGhlIntegrationSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      enabled: z.boolean(),
      outboundWebhookUrl: z.string().trim().max(500),
      sendTwilioSms: z.boolean().default(false),
      webWidgetInput: z.string().trim().max(2000).default(""),
      webWidgetScriptUrl: z.string().trim().max(500).optional(),
      webChannelMode: z.enum(["ghl"]).default("ghl"),
      locationId: z.string().trim().max(120).optional(),
      privateIntegrationToken: z.string().trim().max(500).optional(),
      clearPrivateToken: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const { isValidGhlWebhookUrl } = await import("@/lib/ghl-outbound.server");
    if (data.outboundWebhookUrl && !isValidGhlWebhookUrl(data.outboundWebhookUrl)) {
      throw new Error("Outbound webhook URL must start with https://");
    }

    const { parseGhlWidgetInput } = await import("@/lib/ghl-widget");
    const parsedWidget = parseGhlWidgetInput(data.webWidgetInput, data.webWidgetScriptUrl);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .select("outbound_webhook_secret")
      .eq("restaurant_id", data.restaurantId)
      .maybeSingle();

    const { generateGhlWebhookSecret } = await import("@/lib/ghl-auth.server");
    const secret = existing?.outbound_webhook_secret || generateGhlWebhookSecret();

    const nextToken = data.privateIntegrationToken?.trim() ?? "";
    const upsertRow: Database["public"]["Tables"]["restaurant_ghl_integrations"]["Insert"] = {
      restaurant_id: data.restaurantId,
      enabled: data.enabled,
      outbound_webhook_url: data.outboundWebhookUrl,
      outbound_webhook_secret: secret,
      send_twilio_sms: data.sendTwilioSms,
      web_widget_id: parsedWidget.widgetId,
      web_widget_script_url: parsedWidget.scriptUrl,
      web_channel_mode: data.webChannelMode,
    };

    if (data.locationId !== undefined) {
      upsertRow.location_id = data.locationId.trim();
    }

    if (data.clearPrivateToken) {
      upsertRow.private_integration_token = null;
      upsertRow.private_token_prefix = null;
      upsertRow.last_sync_error = null;
    } else if (nextToken.length > 0) {
      upsertRow.private_integration_token = nextToken;
      upsertRow.private_token_prefix =
        nextToken.length > 8
          ? `${nextToken.slice(0, 6)}...${nextToken.slice(-4)}`
          : `${nextToken.slice(0, 4)}...`;
      upsertRow.last_sync_error = null;
    }

    const { error } = await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .upsert(upsertRow, { onConflict: "restaurant_id" });
    if (error) throw new Error(error.message);

    const { recordAdminAction, restaurantName } = await import("@/lib/admin-audit.server");
    await recordAdminAction(supabaseAdmin, context.userId, {
      action: "restaurant.ghl_updated",
      targetType: "restaurant",
      targetId: data.restaurantId,
      restaurantId: data.restaurantId,
      label: await restaurantName(supabaseAdmin, data.restaurantId),
      details: {
        enabled: data.enabled,
        sendTwilioSms: data.sendTwilioSms,
        webChannelMode: data.webChannelMode,
        hasWebWidget: Boolean(parsedWidget.widgetId),
        hasLocationId: Boolean(data.locationId?.trim()),
        updatedPrivateToken: nextToken.length > 0,
        clearedPrivateToken: Boolean(data.clearPrivateToken),
      },
    });
    return {
      saved: true,
      webWidgetId: parsedWidget.widgetId,
      webWidgetScriptUrl: parsedWidget.scriptUrl,
    };
  });

export const rotateGhlApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const { generateGhlApiKey, generateGhlWebhookSecret, hashGhlToken } =
      await import("@/lib/ghl-auth.server");
    const { rawKey, prefix } = generateGhlApiKey();
    const keyHash = await hashGhlToken(rawKey);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .select("outbound_webhook_secret")
      .eq("restaurant_id", data.restaurantId)
      .maybeSingle();

    const { error } = await supabaseAdmin.from("restaurant_ghl_integrations").upsert(
      {
        restaurant_id: data.restaurantId,
        enabled: true,
        api_key_hash: keyHash,
        api_key_prefix: prefix,
        outbound_webhook_secret: existing?.outbound_webhook_secret || generateGhlWebhookSecret(),
      },
      { onConflict: "restaurant_id" },
    );
    if (error) throw new Error(error.message);

    const { recordAdminAction, restaurantName } = await import("@/lib/admin-audit.server");
    await recordAdminAction(supabaseAdmin, context.userId, {
      action: "restaurant.ghl_key_rotated",
      targetType: "restaurant",
      targetId: data.restaurantId,
      restaurantId: data.restaurantId,
      label: await restaurantName(supabaseAdmin, data.restaurantId),
      details: { prefix },
    });

    return { apiKey: rawKey, prefix };
  });

export const testGhlOutboundWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      eventType: z.enum(["ghl.test", "order.created", "order.paid"]).default("ghl.test"),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: restaurant } = await supabaseAdmin
      .from("restaurants")
      .select("name, phone, timezone, pickup_preparation_minutes, delivery_eta_minutes")
      .eq("id", data.restaurantId)
      .maybeSingle();
    const { PHONE_PUBLIC_ORIGIN } = await import("@/lib/phone-rules");
    const {
      buildGhlOrderCreatedPayload,
      buildGhlOrderPaidPayload,
      buildGhlOrderSmsMessage,
      buildGhlPaymentSmsMessage,
      emitGhlEvent,
    } = await import("@/lib/ghl-outbound.server");
    const samplePaymentUrl = `${PHONE_PUBLIC_ORIGIN}/pay/sample-payment-token`;
    const sampleExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const sampleItems = [{ name: "Chicken Pizza", quantity: 1, options: [{ name: "Regular" }] }];
    const sampleSmsText = buildGhlOrderSmsMessage({
      restaurantName: restaurant?.name || "Restaurant",
      restaurantPhone: restaurant?.phone || "",
      orderNumber: "DL-TEST01",
      customerName: "Test Customer",
      orderType: "pickup",
      totalCents: 1500,
      requestedAt: null,
      timezone: restaurant?.timezone || "Australia/Sydney",
      readyMinutes: restaurant?.pickup_preparation_minutes ?? 20,
      items: sampleItems,
      paymentUrl: samplePaymentUrl,
    });
    const samplePaidSmsText = buildGhlPaymentSmsMessage({
      restaurantName: restaurant?.name || "Restaurant",
      restaurantPhone: restaurant?.phone || "",
      orderNumber: "DL-TEST01",
      customerName: "Test Customer",
      orderType: "pickup",
      amountCents: 1500,
    });

    const payload =
      data.eventType === "order.created"
        ? buildGhlOrderCreatedPayload({
            order: {
              id: "00000000-0000-0000-0000-000000000001",
              order_number: "DL-TEST01",
              order_type: "pickup",
              status: "new",
              payment_status: "link_sent",
              customer_name: "Test Customer",
              customer_phone: "0412345678",
              total_cents: 1500,
              requested_at: null,
            },
            items: sampleItems,
            channel: "web_chat",
            payment: { url: samplePaymentUrl, expiresAt: sampleExpiresAt },
            smsText: sampleSmsText,
          })
        : data.eventType === "order.paid"
          ? buildGhlOrderPaidPayload({
              order: {
                id: "00000000-0000-0000-0000-000000000001",
                order_number: "DL-TEST01",
                order_type: "pickup",
                customer_name: "Test Customer",
                customer_phone: "0412345678",
              },
              paymentId: "00000000-0000-0000-0000-000000000002",
              amountCents: 1500,
              paidAt: new Date().toISOString(),
              smsText: samplePaidSmsText,
            })
          : {
              message: "Test event from 3onShift GoHighLevel integration",
              order_number: "DL-TEST01",
              order_type: "pickup",
              customer_name: "Test Customer",
              customer_phone: "+61412345678",
              total_cents: 1500,
              total_aud: "$15.00",
              payment_url: samplePaymentUrl,
              sms_text: sampleSmsText,
            };

    const result = await emitGhlEvent(data.restaurantId, data.eventType, payload);
    if (result.skipped) {
      throw new Error("Enable GHL integration and save an https:// outbound webhook URL first.");
    }
    if (!result.delivered) {
      throw new Error(result.error || "Webhook test failed.");
    }
    return { delivered: true };
  });

export const testGhlRestConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      locationId: z.string().trim().max(120).optional(),
      privateIntegrationToken: z.string().trim().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .select("location_id, private_integration_token")
      .eq("restaurant_id", data.restaurantId)
      .maybeSingle();

    const locationId = (data.locationId?.trim() || existing?.location_id || "").trim();
    const token = (
      data.privateIntegrationToken?.trim() ||
      existing?.private_integration_token ||
      ""
    ).trim();

    if (!locationId) {
      throw new Error("Enter a GoHighLevel Sub-Account Location ID first.");
    }
    if (!token) {
      throw new Error("Enter or save a GoHighLevel Private Integration Token first.");
    }

    const { testGhlPrivateIntegration } = await import("@/lib/ghl-api.server");
    const result = await testGhlPrivateIntegration({ locationId, token });
    await supabaseAdmin
      .from("restaurant_ghl_integrations")
      .update({ last_sync_error: null })
      .eq("restaurant_id", data.restaurantId);
    return result;
  });

async function persistRestaurantAgentPrompt(options: {
  restaurantId: string;
  userId: string;
  agentPrompt: string;
  generatedWithAi: boolean;
}): Promise<string> {
  const { AGENT_PROMPT_MAX_LENGTH } = await import("@/lib/agent-prompt");
  const trimmed = options.agentPrompt.trim().slice(0, AGENT_PROMPT_MAX_LENGTH);

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin
    .from("restaurants")
    .update({ agent_prompt: trimmed })
    .eq("id", options.restaurantId);
  if (error) throw new Error(error.message);

  const { recordAdminAction, restaurantName } = await import("@/lib/admin-audit.server");
  await recordAdminAction(supabaseAdmin, options.userId, {
    action: "restaurant.update",
    targetType: "restaurant",
    targetId: options.restaurantId,
    restaurantId: options.restaurantId,
    label: await restaurantName(supabaseAdmin, options.restaurantId),
    details: {
      fields: ["agent_prompt"],
      generatedWithAi: options.generatedWithAi,
      length: trimmed.length,
    },
  });

  return trimmed;
}

export const generateGhlAgentPrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const { writeAgentPrompt } = await import("@/lib/agent-prompt.server");
    const generated = await writeAgentPrompt(data.restaurantId);
    if (generated.error || !generated.prompt) {
      throw new Error(generated.error || "Could not generate AI prompt.");
    }

    const prompt = await persistRestaurantAgentPrompt({
      restaurantId: data.restaurantId,
      userId: context.userId,
      agentPrompt: generated.prompt,
      generatedWithAi: true,
    });
    return { prompt };
  });

export const saveGhlAgentPrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      agentPrompt: z.string().trim().max(6000),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const agentPrompt = await persistRestaurantAgentPrompt({
      restaurantId: data.restaurantId,
      userId: context.userId,
      agentPrompt: data.agentPrompt,
      generatedWithAi: false,
    });
    return { saved: true, agentPrompt };
  });
