import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const restaurantInput = z.object({ restaurantId: z.string().uuid() });
const optionSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  price_delta_cents: z.number().int().min(-100_000).max(100_000),
  available: z.boolean(),
  position: z.number().int().min(0).max(1000),
});
const groupSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  required: z.boolean(),
  minimum_choices: z.number().int().min(0).max(50),
  maximum_choices: z.number().int().min(1).max(50),
  position: z.number().int().min(0).max(1000),
  options: z.array(optionSchema).max(50),
});
const itemSchema = z.object({
  id: z.string().uuid().optional(),
  restaurantId: z.string().uuid(),
  sectionId: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1500),
  priceCents: z.number().int().min(0).max(10_000_000),
  available: z.boolean(),
  soldOut: z.boolean(),
  dietaryLabels: z.array(z.string().trim().max(50)).max(20),
  allergenNotes: z.string().trim().max(1500),
  position: z.number().int().min(0).max(1000),
  optionGroups: z.array(groupSchema).max(30),
});

export const getMenu = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const [{ data: sections, error: sectionError }, { data: items, error: itemError }] = await Promise.all([
      context.supabase.from("menu_sections").select("*").eq("restaurant_id", data.restaurantId).order("position").order("created_at"),
      context.supabase.from("menu_items").select("*").eq("restaurant_id", data.restaurantId).order("position").order("created_at"),
    ]);
    if (sectionError) throw new Error(sectionError.message);
    if (itemError) throw new Error(itemError.message);
    const itemIds = items.map((item) => item.id);
    const { data: groups, error: groupError } = itemIds.length
      ? await context.supabase.from("menu_option_groups").select("*").in("menu_item_id", itemIds).order("position")
      : { data: [], error: null };
    if (groupError) throw new Error(groupError.message);
    const groupIds = groups.map((group) => group.id);
    const { data: options, error: optionError } = groupIds.length
      ? await context.supabase.from("menu_options").select("*").in("option_group_id", groupIds).order("position")
      : { data: [], error: null };
    if (optionError) throw new Error(optionError.message);
    return { sections, items, groups, options };
  });

export const saveMenuSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid().optional(), restaurantId: z.string().uuid(), name: z.string().trim().min(1).max(120), position: z.number().int().min(0).max(1000) }))
  .handler(async ({ data, context }) => {
    const query = data.id
      ? context.supabase.from("menu_sections").update({ name: data.name, position: data.position }).eq("id", data.id).eq("restaurant_id", data.restaurantId)
      : context.supabase.from("menu_sections").insert({ restaurant_id: data.restaurantId, name: data.name, position: data.position });
    const { data: section, error } = await query.select("*").single();
    if (error) throw new Error(error.message);
    return section;
  });

export const deleteMenuSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("menu_sections").delete().eq("id", data.id).eq("restaurant_id", data.restaurantId);
    if (error) throw new Error(error.message);
    return { deleted: true };
  });

export const saveMenuItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(itemSchema)
  .handler(async ({ data, context }) => {
    if (data.optionGroups.some((group) => group.minimum_choices > group.maximum_choices || (group.required && group.minimum_choices < 1))) {
      throw new Error("Check required and minimum choices for each option group");
    }
    const itemPayload = {
      restaurant_id: data.restaurantId,
      section_id: data.sectionId,
      name: data.name,
      description: data.description,
      price_cents: data.priceCents,
      available: data.available,
      sold_out: data.soldOut,
      dietary_labels: data.dietaryLabels,
      allergen_notes: data.allergenNotes,
      position: data.position,
    };
    const query = data.id
      ? context.supabase.from("menu_items").update(itemPayload).eq("id", data.id).eq("restaurant_id", data.restaurantId)
      : context.supabase.from("menu_items").insert(itemPayload);
    const { data: item, error } = await query.select("*").single();
    if (error) throw new Error(error.message);

    const { data: existingGroups, error: existingError } = await context.supabase.from("menu_option_groups").select("id").eq("menu_item_id", item.id);
    if (existingError) throw new Error(existingError.message);
    const retainedGroupIds = data.optionGroups.flatMap((group) => group.id ? [group.id] : []);
    const removedGroupIds = existingGroups.map((group) => group.id).filter((id) => !retainedGroupIds.includes(id));
    if (removedGroupIds.length) {
      const { error: deleteError } = await context.supabase.from("menu_option_groups").delete().in("id", removedGroupIds);
      if (deleteError) throw new Error(deleteError.message);
    }

    for (const group of data.optionGroups) {
      const groupPayload = {
        menu_item_id: item.id,
        name: group.name,
        required: group.required,
        minimum_choices: group.minimum_choices,
        maximum_choices: group.maximum_choices,
        position: group.position,
      };
      const groupQuery = group.id
        ? context.supabase.from("menu_option_groups").update(groupPayload).eq("id", group.id)
        : context.supabase.from("menu_option_groups").insert(groupPayload);
      const { data: savedGroup, error: savedGroupError } = await groupQuery.select("*").single();
      if (savedGroupError) throw new Error(savedGroupError.message);
      const { data: existingOptions, error: optionsError } = await context.supabase.from("menu_options").select("id").eq("option_group_id", savedGroup.id);
      if (optionsError) throw new Error(optionsError.message);
      const retainedOptionIds = group.options.flatMap((option) => option.id ? [option.id] : []);
      const removedOptionIds = existingOptions.map((option) => option.id).filter((id) => !retainedOptionIds.includes(id));
      if (removedOptionIds.length) {
        const { error: deleteError } = await context.supabase.from("menu_options").delete().in("id", removedOptionIds);
        if (deleteError) throw new Error(deleteError.message);
      }
      for (const option of group.options) {
        const optionPayload = {
          option_group_id: savedGroup.id,
          name: option.name,
          price_delta_cents: option.price_delta_cents,
          available: option.available,
          position: option.position,
        };
        const optionQuery = option.id
          ? context.supabase.from("menu_options").update(optionPayload).eq("id", option.id)
          : context.supabase.from("menu_options").insert(optionPayload);
        const { error: optionSaveError } = await optionQuery;
        if (optionSaveError) throw new Error(optionSaveError.message);
      }
    }
    return item;
  });

export const deleteMenuItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), restaurantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("menu_items").delete().eq("id", data.id).eq("restaurant_id", data.restaurantId);
    if (error) throw new Error(error.message);
    return { deleted: true };
  });

export const updateMenuItemAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), restaurantId: z.string().uuid(), available: z.boolean().optional(), soldOut: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    const patch: { available?: boolean; sold_out?: boolean } = {};
    if (data.available !== undefined) patch.available = data.available;
    if (data.soldOut !== undefined) patch.sold_out = data.soldOut;
    const { data: item, error } = await context.supabase.from("menu_items").update(patch).eq("id", data.id).eq("restaurant_id", data.restaurantId).select("*").single();
    if (error) throw new Error(error.message);
    return item;
  });

export const saveDeliveryAreas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ restaurantId: z.string().uuid(), areas: z.array(z.object({ postcode: z.string().regex(/^\d{4}$/), suburb: z.string().trim().max(120) })).max(500) }))
  .handler(async ({ data, context }) => {
    const { error: deleteError } = await context.supabase.from("delivery_areas").delete().eq("restaurant_id", data.restaurantId);
    if (deleteError) throw new Error(deleteError.message);
    if (!data.areas.length) return [];
    const { data: areas, error } = await context.supabase.from("delivery_areas").insert(data.areas.map((area) => ({ ...area, restaurant_id: data.restaurantId }))).select("*");
    if (error) throw new Error(error.message);
    return areas;
  });

export const getDeliveryAreas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restaurantInput)
  .handler(async ({ data, context }) => {
    const { data: areas, error } = await context.supabase.from("delivery_areas").select("*").eq("restaurant_id", data.restaurantId).order("postcode");
    if (error) throw new Error(error.message);
    return areas;
  });
