import { z } from "zod";

export const extractedOptionSchema = z.object({
  name: z.string().trim().min(1).max(120),
  price_delta_aud: z.number().finite().min(-1000).max(1000).default(0),
});

export const extractedGroupSchema = z.object({
  name: z.string().trim().min(1).max(120),
  required: z.boolean().default(false),
  minimum_choices: z.number().int().min(0).max(50).default(0),
  maximum_choices: z.number().int().min(0).max(50).default(1),
  options: z.array(extractedOptionSchema).max(50).default([]),
});

export const extractedItemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1500).default(""),
  price_aud: z.number().finite().min(0).max(100000).default(0),
  dietary_labels: z.array(z.string().trim().max(50)).max(20).default([]),
  allergen_notes: z.string().trim().max(1500).default(""),
  option_groups: z.array(extractedGroupSchema).max(30).default([]),
});

export const extractedSectionSchema = z.object({
  name: z.string().trim().min(1).max(120),
  items: z.array(extractedItemSchema).max(200).default([]),
});

export const extractedMenuSchema = z.object({
  sections: z.array(extractedSectionSchema).min(1).max(50),
});

export type ExtractedMenu = z.infer<typeof extractedMenuSchema>;

/** Strips optional markdown code fences and validates Gemini's JSON menu payload. */
export function parseExtractedMenuJson(rawText: string): ExtractedMenu {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("Gemini returned an unreadable menu format. Please try again.");
  }

  const result = extractedMenuSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error("Could not find menu sections and items in the provided input.");
  }

  return {
    sections: result.data.sections
      .filter((section) => section.items.length > 0)
      .map((section) => ({
        name: section.name,
        items: section.items.map((item) => ({
          ...item,
          option_groups: item.option_groups
            .filter((group) => group.options.length > 0)
            .map((group) => {
              const min = group.required
                ? Math.max(1, group.minimum_choices)
                : Math.max(0, group.minimum_choices);
              const max = Math.max(min || 1, group.maximum_choices);
              return {
                ...group,
                minimum_choices: min,
                maximum_choices: max,
              };
            }),
        })),
      })),
  };
}
