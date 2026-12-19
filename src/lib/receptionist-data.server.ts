import { ZodError } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { PREMIUM_CALL_MODEL } from "./call-quality";
import { localIsoWithOffset } from "./restaurant-rules";
import { checkOrderTime } from "./order-timing";
import { isUsablePhoneNumber, spokenPhoneNumber } from "./phone-rules";
import { toAuMobile } from "./order-text";
import { expandOrderCodes, menuCodes, orderUsesCodes } from "./menu-codes";
import { z } from "zod";
import { orderTimestampSchema } from "./voice-tools";
import { cancelPreparedAction, confirmOrder, confirmReservation, prepareOrder, prepareReservation, requestCallback, type VoiceToolContext } from "./voice-tools";

type Restaurant = Database["public"]["Tables"]["restaurants"]["Row"];
type OpeningHours = Database["public"]["Tables"]["opening_hours"]["Row"][];
export type ReceptionistData = { restaurant: Restaurant; openingHours: OpeningHours; menuText: string; sharedInstructions?: string };
type MenuItem = Database["public"]["Tables"]["menu_items"]["Row"];
type OptionGroup = Database["public"]["Tables"]["menu_option_groups"]["Row"];
type MenuOption = Database["public"]["Tables"]["menu_options"]["Row"];

// The reasoning model behind website text chat. The owner asked for a stronger model (Dec 2026);
// prices, availability and booking rules are still enforced by the tools below, not by the model.
// Phone calls and Website Talk use GPT-5.4 mini via phoneModelFor; text chat keeps this stronger model.
export const RECEPTIONIST_MODEL = PREMIUM_CALL_MODEL;

/** How customers pay and how times are passed to tools: one wording for phone, website Talk and website chat. */
export function receptionistOrderRules(restaurant: Pick<Restaurant, "sms_order_confirmation_enabled" | "phone_number">): string {
  const payment = restaurant.sms_order_confirmation_enabled && restaurant.phone_number
    ? "Payment: as soon as an order is saved, the customer is texted their order details and a secure online payment link on the mobile number they gave. When they ask how or when to pay, and again once the order is saved, tell them the link is coming by text and that they pay through it to confirm the order. Never say payment is only taken at pickup, in store or on delivery. Never take card details yourself. Ask for an Australian mobile number, because the text cannot reach a landline."
    : "Payment: this restaurant sends no payment link; the customer pays on pickup or delivery. Never take card details yourself.";
  return `${payment}
Pickup & delivery date and time: always ask what date and time the customer wants for pickup or delivery (for example as soon as possible, tonight at 7:00 PM, or tomorrow at 12:30 PM) before preparing or confirming the order, unless they already told you.
As soon as the customer gives a pickup or delivery date and time, call check_order_time before collecting more details or promising that time. Check again whenever they change it. If closed, tell them the restaurant is closed at that time and read the next opening date and time returned by the tool. Ask them to choose another time; never silently move their order. If the date, AM/PM or pickup versus delivery is unclear, clarify it first. Never confirm an order for a closed time. Opening time is not a promise that food is ready immediately; keep preparation and notice requirements.
Times for tools: the local time now is on the last line of these instructions, with its tool timestamp. Pass every order or booking time in exactly the form of that timestamp (date, time with seconds, and the same UTC offset), working out words like "tonight at eight", "in an hour" or "tomorrow lunch" yourself; never ask the customer for a date format. For "now" or "as soon as possible" pass null as requested_at.`;
}

/**
 * The clock, always the last line of any instructions: text that changes must come after everything that does not,
 * so the menu and rules before it keep the cheaper already-seen price. Whole minutes only, for the same reason.
 */
export function receptionistClockLine(timezone: string, nowMs = Date.now()): string {
  const minute = nowMs - (nowMs % 60_000);
  const spoken = new Intl.DateTimeFormat("en-AU", { timeZone: timezone, dateStyle: "full", timeStyle: "short" }).format(new Date(minute));
  return `Current local time: ${spoken} (${timezone}). As a tool timestamp: ${localIsoWithOffset(timezone, minute)}.`;
}

/**
 * What a phone call's instructions say about the number the customer is ringing from. Only the recorded caller number
 * of that call is used, never a forwarded-from number.
 */
export function callerNumberRule(callerNumber: string | null): string {
  if (!callerNumber || !isUsablePhoneNumber(callerNumber))
    return "Caller's number: hidden on this call. Ask the caller for their mobile number and repeat it back before preparing an order, booking or callback.";
  const said = spokenPhoneNumber(callerNumber);
  const landline = toAuMobile(callerNumber) ? "" : " This is not an Australian mobile, so for an order that is paid by a texted link ask for a mobile number instead.";
  return `Caller's number: the caller is ringing from ${said}. Do not ask them to say a phone number. Still ask for their name, then ask once, in your own short words, whether the number they are calling from is the best one for their order text or for staff to reach them. If yes, pass exactly ${callerNumber} as customer_phone. If they give a different number, repeat it back and pass that one.${landline}`;
}

/** Accuracy rules shared by phone, website Talk and website chat, so every channel answers from the same facts. */
export const RECEPTIONIST_ACCURACY_RULES = `Accuracy rules:
- Answer only from the restaurant facts, menu and tool results above. If a fact is not there (slices, size in centimetres, ingredients, spice level, wait times beyond the stated minutes, parking, specials), say you don't have that detail and offer to have staff confirm; never guess or say "usually".
- Match what the customer says to the menu by meaning, not exact words, and allow for mishearing. If two dishes share a name or could both fit, ask which one, naming the difference (for example pizza or pasta, and the price). Never pick silently.
- If the customer leaves the choice to you ("any pizza", "whatever is good"), pick one fitting dish, say its name and price, and carry on unless they object.
- A dish or deal whose menu line has no choice group cannot take option IDs: put the customer's choices (which pizzas, which drink, no onion, extra sauce) in that item's notes exactly as asked, and read them back. Only quote an extra charge that the menu lists.
- Work out totals only from menu prices and tool results. Before a tool gives a total, call your figure an estimate.
- Collect name and mobile number once, after the items are settled, and never again in the same conversation. Always ask the customer for their name and hear it before preparing an order, booking or callback. Never guess a name or number, leave one out, or pass a stand-in such as "unknown" or "not provided": the tools refuse it. A phone number must be a complete number the customer said or confirmed.
- When a tool refuses, read its reason carefully and fix what it names: correct a wrong ID or missing choice yourself and try again once without telling the customer; for a real limit (closed, too soon, outside delivery area, a named dish unavailable) tell the customer that exact reason and one way forward. Never say a dish is unavailable unless the menu line or the tool names that dish as unavailable, and never ask the customer to swap a dish for any other reason.
- Never change, drop or add an item the customer did not ask for.`;

const dollars = (cents: number) => `$${(cents / 100).toFixed(2).replace(/\.00$/, "")}`;
const MENU_KEY = "Each line: Name [item ID] price in AUD; dietary labels; description; allergens. After each |, a choice group with option IDs in brackets and any price change. A dish with no allergens entry has no allergen information supplied: never assume it is allergen-free.";

/** One short line per dish, with only the facts and IDs the receptionist needs: this text is re-read on every reply. */
export function formatMenu(items: MenuItem[], groups: OptionGroup[], options: MenuOption[]): string {
  // Short codes instead of 36-character IDs: the IDs were about half of this text. expandMenuCodes turns them back.
  const codes = menuCodes([...items.map((item) => item.id), ...options.map((option) => option.id)]);
  const code = (id: string) => codes.get(id) ?? id;
  return items.map((item) => {
    const facts = [
      `${item.name} [${code(item.id)}] ${dollars(item.price_cents)}`,
      item.available && !item.sold_out ? "" : "UNAVAILABLE",
      item.dietary_labels.join(", "),
      item.description?.trim(),
      item.allergen_notes?.trim() ? `allergens: ${item.allergen_notes.trim()}` : "",
    ].filter(Boolean).join("; ");
    const choices = groups.filter((group) => group.menu_item_id === item.id).map((group) => {
      const minimum = Math.max(group.minimum_choices, group.required ? 1 : 0);
      const picks = options.filter((option) => option.option_group_id === group.id).map((option) => {
        const delta = option.price_delta_cents ? ` ${option.price_delta_cents > 0 ? "+" : "-"}${dollars(Math.abs(option.price_delta_cents))}` : "";
        return `${option.name} [${code(option.id)}]${delta}${option.available ? "" : " UNAVAILABLE"}`;
      }).join(", ");
      return `${group.name} (choose ${minimum === group.maximum_choices ? minimum : `${minimum}-${group.maximum_choices}`}): ${picks}`;
    });
    return [facts, ...choices].join(" | ");
  }).join("\n");
}

// Shared by the browser test call and real phone calls so both use the same menu facts and tools.
export async function loadReceptionistData(restaurantId: string): Promise<ReceptionistData> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [{ data: restaurant, error: restaurantError }, { data: openingHours, error: hoursError }, areas, dates, settings] = await Promise.all([
    supabaseAdmin.from("restaurants").select("*").eq("id", restaurantId).single(),
    supabaseAdmin.from("opening_hours").select("*").eq("restaurant_id", restaurantId),
    supabaseAdmin.from("seating_areas").select("id, name, capacity").eq("restaurant_id", restaurantId).eq("active", true),
    supabaseAdmin.from("reservation_special_dates").select("date, is_closed, open_time, close_time").eq("restaurant_id", restaurantId),
    supabaseAdmin.from("platform_settings").select("shared_ai_instructions").eq("id", true).single(),
  ]);
  if (restaurantError || hoursError || areas.error || dates.error || settings.error) throw new Error("The restaurant’s voice settings could not be loaded");
  // Bookings by phone or test call follow the restaurant's plan, like the website does.
  const { checkServiceAccess } = await import("@/lib/subscriptions.server");
  if (!(await checkServiceAccess(restaurantId, "reservations")).allowed) restaurant.reservations_enabled = false;
  const { data: items, error: itemsError } = await supabaseAdmin.from("menu_items").select("*").eq("restaurant_id", restaurant.id).order("position").limit(150);
  if (itemsError) throw new Error(itemsError.message);
  const itemIds = items.map((item) => item.id);
  const { data: groups, error: groupsError } = itemIds.length ? await supabaseAdmin.from("menu_option_groups").select("*").in("menu_item_id", itemIds).limit(500) : { data: [], error: null };
  if (groupsError) throw new Error(groupsError.message);
  const groupIds = groups.map((group) => group.id);
  const { data: options, error: optionsError } = groupIds.length ? await supabaseAdmin.from("menu_options").select("*").in("option_group_id", groupIds).limit(1000) : { data: [], error: null };
  if (optionsError) throw new Error(optionsError.message);
  const menuText = items.length ? `${MENU_KEY}\n${formatMenu(items, groups, options)}` : "";
  return { restaurant, openingHours, sharedInstructions: settings.data.shared_ai_instructions, menuText: `${menuText || "No menu items have been added. Tell callers to ask staff for the current menu."}
Booking seating areas (use exact seating_area_id or null for no preference): ${JSON.stringify(restaurant.reservation_seating_enabled ? areas.data : [])}
Special booking dates override weekly opening hours: ${JSON.stringify(dates.data)}` };
}

/** Turns the short menu codes in an order request back into full IDs for this restaurant. Full IDs pass straight through. */
export async function expandMenuCodes<T>(restaurantId: string, input: T): Promise<T> {
  if (!orderUsesCodes(input)) return input;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: items, error: itemsError } = await supabaseAdmin.from("menu_items").select("id").eq("restaurant_id", restaurantId).limit(1000);
  if (itemsError) throw new Error(itemsError.message);
  const itemIds = items.map((item) => item.id);
  const { data: groups, error: groupsError } = itemIds.length ? await supabaseAdmin.from("menu_option_groups").select("id").in("menu_item_id", itemIds).limit(1000) : { data: [], error: null };
  if (groupsError) throw new Error(groupsError.message);
  const groupIds = groups.map((group) => group.id);
  const { data: options, error: optionsError } = groupIds.length ? await supabaseAdmin.from("menu_options").select("id").in("option_group_id", groupIds).limit(1000) : { data: [], error: null };
  if (optionsError) throw new Error(optionsError.message);
  return expandOrderCodes(input, itemIds, options.map((option) => option.id));
}

export const receptionistTools = [
  {
    type: "function" as const, name: "check_order_time", description: "Check a requested pickup or delivery date and time against the restaurant's hours before collecting customer details. Returns whether open and the next opening when closed; does not save or change an order.",
    parameters: { type: "object", properties: { order_type: { type: "string", enum: ["pickup", "delivery"] }, requested_at: { type: ["string", "null"], description: "Requested local date/time with UTC offset; null for ASAP" } }, required: ["order_type", "requested_at"], additionalProperties: false }, strict: true,
  },
  {
    type: "function" as const,
    name: "prepare_order",
    description: "Validate the current menu, options, prices, delivery area and time, then prepare an order without saving it.",
    parameters: {
      type: "object",
      properties: {
        order_type: { type: "string", enum: ["pickup", "delivery"] },
        customer_name: { type: "string" }, customer_phone: { type: "string" },
        requested_at: { type: ["string", "null"], description: "ISO timestamp or null for the earliest available time" },
        delivery_address: { type: "string" }, delivery_suburb: { type: "string" }, delivery_postcode: { type: "string" }, notes: { type: "string" },
        items: { type: "array", items: { type: "object", properties: { menu_item_id: { type: "string" }, quantity: { type: "integer" }, option_ids: { type: "array", items: { type: "string" } }, notes: { type: "string" } }, required: ["menu_item_id", "quantity", "option_ids", "notes"], additionalProperties: false } },
      },
      required: ["order_type", "customer_name", "customer_phone", "requested_at", "delivery_address", "delivery_suburb", "delivery_postcode", "notes", "items"], additionalProperties: false,
    }, strict: true,
  },
  {
    type: "function" as const, name: "confirm_order", description: "Save a previously prepared order only after explicit caller confirmation of the exact proposal.",
    parameters: { type: "object", properties: { operation_id: { type: "string" }, caller_confirmed: { type: "boolean" } }, required: ["operation_id", "caller_confirmed"], additionalProperties: false }, strict: true,
  },
  {
    type: "function" as const, name: "prepare_reservation", description: "Check opening hours, advance rules and capacity, then prepare a table reservation without saving it.",
    parameters: { type: "object", properties: { customer_name: { type: "string" }, customer_phone: { type: "string" }, reservation_start: { type: "string" }, party_size: { type: "integer" }, notes: { type: "string" }, customer_email: { type: "string", description: "Guest email or empty string when not supplied" }, custom_answer: { type: "string", description: "Answer to the restaurant custom question or empty string" }, seating_area_id: { type: ["string", "null"], description: "Exact seating area ID or null for no preference" } }, required: ["customer_name", "customer_phone", "reservation_start", "party_size", "notes", "customer_email", "custom_answer", "seating_area_id"], additionalProperties: false }, strict: true,
  },
  {
    type: "function" as const, name: "confirm_reservation", description: "Save a prepared reservation after explicit caller confirmation of the exact proposal.",
    parameters: { type: "object", properties: { operation_id: { type: "string" }, caller_confirmed: { type: "boolean" } }, required: ["operation_id", "caller_confirmed"], additionalProperties: false }, strict: true,
  },
  {
    type: "function" as const, name: "request_callback", description: "Save a staff callback request for an uncertain or unsupported request.",
    parameters: { type: "object", properties: { customer_name: { type: "string" }, customer_phone: { type: "string" }, reason: { type: "string" } }, required: ["customer_name", "customer_phone", "reason"], additionalProperties: false }, strict: true,
  },
  {
    type: "function" as const, name: "cancel_prepared_action", description: "Cancel a pending order or reservation proposal when the caller corrects or declines it.",
    parameters: { type: "object", properties: { operation_id: { type: "string" } }, required: ["operation_id"], additionalProperties: false }, strict: true,
  },
];

export async function runReceptionistTool(context: VoiceToolContext, name: string, args: unknown): Promise<{ message: string }> {
  if (name === "check_order_time") {
    const input = z.object({ order_type: z.enum(["pickup", "delivery"]), requested_at: orderTimestampSchema.nullable() }).parse(args);
    return checkOrderTime(context.restaurant, context.openingHours, input.order_type, input.requested_at);
  }
  if (name === "prepare_order") return prepareOrder(context, await expandMenuCodes(context.restaurant.id, args));
  if (name === "confirm_order") return confirmOrder(context, args);
  if (name === "prepare_reservation") return prepareReservation(context, args);
  if (name === "confirm_reservation") return confirmReservation(context, args);
  if (name === "request_callback") return requestCallback(context, args);
  if (name === "cancel_prepared_action") return cancelPreparedAction(context, args);
  throw new Error("Unsupported backend tool");
}

/**
 * Runs a tool for the model and always returns something to send back: a rule the caller broke (closed, outside the
 * delivery area, unavailable dish) comes back as { error } so the receptionist can explain it instead of failing.
 */
export async function runReceptionistToolForModel(context: VoiceToolContext, name: string, rawArguments: string, run: typeof runReceptionistTool = runReceptionistTool): Promise<{ message?: string; error?: string }> {
  try {
    return await run(context, name, JSON.parse(rawArguments) as unknown);
  } catch (error) {
    const reason = error instanceof ZodError
      ? `Missing or invalid details: ${error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ")}`
      : error instanceof Error && error.message ? error.message : "The action could not be completed";
    // Kept in the server log so a call review can show why an order or booking was refused; reasons carry no customer details.
    console.warn(JSON.stringify({ event: "receptionist_tool_refused", call_id: context.callId, tool: name, reason }));
    return { error: reason };
  }
}
