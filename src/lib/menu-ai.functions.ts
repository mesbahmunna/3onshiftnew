import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { extractedMenuSchema, parseExtractedMenuJson } from "@/lib/menu-ai";

const GEMINI_MODEL = "gemini-2.5-flash";
const OPENAI_FALLBACK_MODEL = "gpt-5.4-mini";

const SYSTEM_PROMPT = `You are a restaurant menu extraction assistant.
Extract the restaurant menu from the provided text, image, or PDF into strict JSON matching this schema:
{
  "sections": [
    {
      "name": "Section Name (e.g. Entrees, Mains, Pizza, Drinks)",
      "items": [
        {
          "name": "Dish Name",
          "description": "Short dish description if present, else empty string",
          "price_aud": 18.50,
          "dietary_labels": ["Vegan", "Gluten Free"],
          "allergen_notes": "Allergens if explicitly stated, else empty string",
          "option_groups": [
            {
              "name": "Size or Choice group name",
              "required": true,
              "minimum_choices": 1,
              "maximum_choices": 1,
              "options": [
                { "name": "Regular", "price_delta_aud": 0 },
                { "name": "Large", "price_delta_aud": 5 }
              ]
            }
          ]
        }
      ]
    }
  ]
}
Rules:
- Use numeric AUD prices (e.g. 18.5, not "$18.50"). If a dish has multiple sizes with separate prices (e.g. Regular $16 / Large $22), set base price_aud to the smallest price (16) and add a required "Size" option_group with price_delta_aud (0 and 6).
- If no section header is visible, group items under "Menu".
- Never invent allergens that are not written on the menu.
- Return ONLY valid JSON.`;

const extractInputSchema = z.object({
  restaurantId: z.string().uuid(),
  text: z.string().trim().max(50_000).optional(),
  file: z
    .object({
      name: z.string().trim().min(1).max(200),
      mimeType: z.enum(["application/pdf", "image/png", "image/jpeg", "image/webp"]),
      dataUrl: z.string().min(10).max(7_500_000),
    })
    .optional(),
});

function parseBase64DataUrl(dataUrl: string, fallbackMime: string): { mimeType: string; base64: string } {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl);
  if (match?.[1] && match[2]) {
    return { mimeType: match[1], base64: match[2] };
  }
  return { mimeType: fallbackMime, base64: dataUrl };
}

async function runDirectGeminiExtraction(
  apiKey: string,
  promptText: string,
  file?: { name: string; mimeType: "application/pdf" | "image/png" | "image/jpeg" | "image/webp"; dataUrl: string },
): Promise<string> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: promptText },
  ];
  if (file) {
    const parsed = parseBase64DataUrl(file.dataUrl, file.mimeType);
    parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
  }
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    },
  );
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`Gemini menu extraction failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }
  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
}

async function runDirectOpenAiExtraction(
  apiKey: string,
  promptText: string,
  file?: { name: string; mimeType: "application/pdf" | "image/png" | "image/jpeg" | "image/webp"; dataUrl: string },
): Promise<string> {
  const content: Array<Record<string, unknown>> = [{ type: "input_text", text: promptText }];
  if (file) {
    if (file.mimeType === "application/pdf") {
      content.push({ type: "input_file", filename: file.name, file_data: file.dataUrl });
    } else {
      content.push({ type: "input_image", image_url: file.dataUrl });
    }
  }
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: OPENAI_FALLBACK_MODEL,
      instructions: SYSTEM_PROMPT,
      input: [{ role: "user", content }],
      text: { format: { type: "json_object" } },
      store: false,
    }),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`OpenAI menu extraction failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }
  const payload = (await response.json()) as {
    output_text?: string;
    output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
  };
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text;
  }
  return (
    payload.output
      ?.flatMap((item) => (item.type === "message" ? (item.content ?? []) : []))
      .map((part) => (part.type === "output_text" ? (part.text ?? "") : ""))
      .join("") ?? ""
  );
}

export const extractMenuWithGemini = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(extractInputSchema)
  .handler(async ({ data, context }) => {
    const { data: restaurant, error: accessError } = await context.supabase
      .from("restaurants")
      .select("id")
      .eq("id", data.restaurantId)
      .maybeSingle();
    if (accessError || !restaurant) {
      throw new Error("You do not have access to this restaurant");
    }

    if (!data.text?.trim() && !data.file) {
      throw new Error("Upload a PDF/image or paste your menu text first.");
    }
    const geminiKey = process.env["GEMINI_API_KEY"]?.trim();
    const openAiKey = process.env["OPENAI_API_KEY"]?.trim();
    if (!geminiKey && !openAiKey) {
      throw new Error("Menu extraction requires GEMINI_API_KEY or OPENAI_API_KEY on this server.");
    }

    const promptText = data.text?.trim()
      ? `Extract the menu from the following input:\n\n${data.text.trim()}`
      : "Extract the full menu from the attached file.";

    const content = geminiKey
      ? await runDirectGeminiExtraction(geminiKey, promptText, data.file)
      : await runDirectOpenAiExtraction(openAiKey!, promptText, data.file);

    if (typeof content !== "string" || !content.trim()) {
      throw new Error("AI did not return any menu items. Try a clearer image or paste text.");
    }

    const menu = parseExtractedMenuJson(content);
    if (!menu.sections.length) {
      throw new Error("No menu items could be extracted. Please check your file or text.");
    }
    return menu;
  });

export const importExtractedMenu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid(),
      menu: extractedMenuSchema,
    }),
  )
  .handler(async ({ data, context }) => {
    const { data: existingSections, error: secErr } = await context.supabase
      .from("menu_sections")
      .select("id, name, position")
      .eq("restaurant_id", data.restaurantId)
      .order("position");
    if (secErr) throw new Error(secErr.message);

    const sectionByName = new Map(existingSections.map((s) => [s.name.trim().toLowerCase(), s.id]));
    let nextSectionPos = existingSections.length;
    let importedItems = 0;

    for (const section of data.menu.sections) {
      const key = section.name.trim().toLowerCase();
      let sectionId = sectionByName.get(key);
      if (!sectionId) {
        const { data: createdSection, error: createSecErr } = await context.supabase
          .from("menu_sections")
          .insert({
            restaurant_id: data.restaurantId,
            name: section.name.trim(),
            position: nextSectionPos++,
          })
          .select("id")
          .single();
        if (createSecErr) throw new Error(createSecErr.message);
        sectionId = createdSection.id;
        sectionByName.set(key, sectionId);
      }

      const { count: existingCount } = await context.supabase
        .from("menu_items")
        .select("id", { count: "exact", head: true })
        .eq("section_id", sectionId);
      let itemPos = existingCount ?? 0;

      for (const item of section.items) {
        const { data: createdItem, error: itemErr } = await context.supabase
          .from("menu_items")
          .insert({
            restaurant_id: data.restaurantId,
            section_id: sectionId,
            name: item.name,
            description: item.description,
            price_cents: Math.round(item.price_aud * 100),
            available: true,
            sold_out: false,
            dietary_labels: item.dietary_labels,
            allergen_notes: item.allergen_notes,
            position: itemPos++,
          })
          .select("id")
          .single();
        if (itemErr) throw new Error(itemErr.message);
        importedItems += 1;

        for (let gIdx = 0; gIdx < item.option_groups.length; gIdx++) {
          const group = item.option_groups[gIdx]!;
          const { data: createdGroup, error: groupErr } = await context.supabase
            .from("menu_option_groups")
            .insert({
              menu_item_id: createdItem.id,
              name: group.name,
              required: group.required,
              minimum_choices: group.minimum_choices,
              maximum_choices: group.maximum_choices,
              position: gIdx,
            })
            .select("id")
            .single();
          if (groupErr) throw new Error(groupErr.message);

          if (group.options.length) {
            const { error: optErr } = await context.supabase.from("menu_options").insert(
              group.options.map((opt, oIdx) => ({
                option_group_id: createdGroup.id,
                name: opt.name,
                price_delta_cents: Math.round(opt.price_delta_aud * 100),
                available: true,
                position: oIdx,
              })),
            );
            if (optErr) throw new Error(optErr.message);
          }
        }
      }
    }

    return { importedItems };
  });
