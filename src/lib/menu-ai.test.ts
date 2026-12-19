import { describe, expect, it } from "vitest";
import { parseExtractedMenuJson } from "./menu-ai";

describe("parseExtractedMenuJson", () => {
  it("parses fenced JSON and normalises required option group bounds", () => {
    const raw = `\`\`\`json
    {
      "sections": [
        {
          "name": "Pizza",
          "items": [
            {
              "name": "Margherita",
              "description": "San Marzano tomato, fior di latte, basil",
              "price_aud": 22.5,
              "dietary_labels": ["Vegetarian"],
              "allergen_notes": "Contains dairy and gluten",
              "option_groups": [
                {
                  "name": "Size",
                  "required": true,
                  "minimum_choices": 0,
                  "maximum_choices": 0,
                  "options": [
                    { "name": "Regular", "price_delta_aud": 0 },
                    { "name": "Large", "price_delta_aud": 6 }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
    \`\`\``;

    const menu = parseExtractedMenuJson(raw);
    expect(menu.sections).toHaveLength(1);
    expect(menu.sections[0]!.items[0]!.option_groups[0]).toMatchObject({
      name: "Size",
      required: true,
      minimum_choices: 1,
      maximum_choices: 1,
    });
  });

  it("throws a clear error on invalid JSON", () => {
    expect(() => parseExtractedMenuJson("not json")).toThrow(
      "Gemini returned an unreadable menu format",
    );
  });
});
