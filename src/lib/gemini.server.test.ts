import { describe, expect, it, vi } from "vitest";
import { extractGeminiResponseText, GEMINI_MODEL, generateWithGemini } from "./gemini.server";

describe("extractGeminiResponseText", () => {
  it("joins non-thought text parts and skips reasoning parts", () => {
    const text = extractGeminiResponseText({
      candidates: [
        {
          content: {
            parts: [
              { text: "internal reasoning", thought: true },
              { text: "First line\n" },
              { text: "Second line" },
            ],
          },
        },
      ],
    });
    expect(text).toBe("First line\nSecond line");
  });
});

describe("generateWithGemini", () => {
  it("sends x-goog-api-key header and parses text output", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Generated prompt" }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    try {
      const result = await generateWithGemini({
        apiKey: "test-gemini-key",
        systemInstruction: "Be concise.",
        userText: "Restaurant details",
        responseMimeType: "text/plain",
        maxOutputTokens: 2048,
      });

      expect(result).toBe("Generated prompt");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      );
      expect((init as RequestInit).headers).toMatchObject({
        "Content-Type": "application/json",
        "x-goog-api-key": "test-gemini-key",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
