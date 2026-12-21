import { generateWithGemini } from "./gemini.server";
import { directResponse as streamResponse } from "./openai-direct.server";
import { AGENT_PROMPT_MAX_LENGTH } from "@/lib/agent-prompt";
import { loadReceptionistData, RECEPTIONIST_MODEL } from "@/lib/receptionist-data.server";

const WRITER_INSTRUCTIONS = `You write the training and instruction notes for a restaurant's AI assistant, which answers phone calls and website chat, takes pickup and delivery orders and books tables.
You are given one restaurant's saved details, opening hours, services and full menu. Study them and write notes that make the assistant sound like someone who works there and knows this menu well.
Write in plain text, in second person ("You ..."), as short headed sections with one instruction per line, in Australian English. Cover:
- Personality and tone that suit this cuisine and venue.
- What the restaurant is known for and how to describe it in one sentence.
- Menu knowledge: the main categories, popular or signature-looking dishes to recommend, good pairings and add-ons to suggest, and deals or combos and what the customer must choose for each.
- Dishes that are easy to confuse (same or similar names, sizes, bases) and the question to ask to tell them apart.
- Dietary guidance drawn only from the labels and allergen notes given.
- How to handle common situations here: undecided customers, large orders, items with required choices, requests outside the menu, closing-time orders, bookings if offered.
Rules for your writing:
- Use only facts in the supplied details. Never invent dishes, prices, ingredients, sizes, slice counts, allergen claims, offers, wait times or policies. Where a useful fact is missing, tell the assistant to say it will have staff confirm.
- Do not copy the whole menu or list prices: the assistant already has the live menu and prices. Refer to dishes by name.
- Do not write rules about payment, order confirmation, allergy safety wording or tool use: the system already enforces those.
- No markdown symbols, no IDs, no preamble or closing remarks. Stay under 4,500 characters.`;

/** Writes a draft prompt from the restaurant's saved details and menu. The caller must already have checked access. */
export async function writeAgentPrompt(restaurantId: string): Promise<{ prompt: string; error: string | null }> {
  const { restaurant: r, openingHours, menuText } = await loadReceptionistData(restaurantId);
  const hours = openingHours
    .map((h) => `day ${h.day_of_week} (0 = Sunday): ${h.is_closed ? "closed" : `${h.open_time}–${h.close_time}${h.second_open_time ? ` and ${h.second_open_time}–${h.second_close_time}` : ""}`}`)
    .join("; ");
  const details = `Restaurant: ${r.name}; assistant name ${r.receptionist_name}; cuisine ${r.cuisine_type}; ${r.suburb} ${r.state}.
Description: ${r.description}
Opening hours: ${hours || "not supplied"}
Services: pickup ${r.pickup_enabled} (ready in about ${r.pickup_preparation_minutes} minutes); delivery ${r.delivery_enabled} (fee ${r.delivery_fee_cents} cents, minimum ${r.delivery_minimum_cents} cents); table bookings ${r.reservations_enabled} (${r.reservation_min_party_size}-${r.reservation_max_party_size} guests).
Approved answers to common questions: ${JSON.stringify(r.common_questions)}
Allergy wording: ${r.allergen_policy}
Menu:
${menuText}`;

  try {
    const geminiKey = process.env["GEMINI_API_KEY"]?.trim();
    let text = "";
    if (geminiKey) {
      text = await generateWithGemini({
        apiKey: geminiKey,
        systemInstruction: WRITER_INSTRUCTIONS,
        userText: details,
        responseMimeType: "text/plain",
        maxOutputTokens: 2048,
      });
    } else {
      const stream = await streamResponse(
        {
          model: RECEPTIONIST_MODEL,
          input: [{ role: "user", content: details }],
          instructions: WRITER_INSTRUCTIONS,
          reasoning: { effort: "low" },
        },
        { maxRetries: 0 },
      );
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") text += event.delta;
      }
    }
    const prompt = text.trim().slice(0, AGENT_PROMPT_MAX_LENGTH);
    if (!prompt) return { prompt: "", error: "The AI returned nothing. Please try again." };
    return { prompt, error: null };
  } catch (error) {
    console.error("writeAgentPrompt failed", error instanceof Error ? error.message : error);
    return { prompt: "", error: "The prompt could not be generated right now. Please try again." };
  }
}
