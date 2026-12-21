export const GEMINI_MODEL = "gemini-3.5-flash-lite";

export type GeminiInlineFile = {
  name: string;
  mimeType: "application/pdf" | "image/png" | "image/jpeg" | "image/webp";
  dataUrl: string;
};

function parseBase64DataUrl(
  dataUrl: string,
  fallbackMime: string,
): { mimeType: string; base64: string } {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl);
  if (match?.[1] && match[2]) {
    return { mimeType: match[1], base64: match[2] };
  }
  return { mimeType: fallbackMime, base64: dataUrl };
}

type GeminiPart =
  { text?: string; thought?: boolean } | { inlineData: { mimeType: string; data: string } };

type GeminiGenerateResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
  }>;
};

/**
 * Extracts text parts from a Gemini response while skipping internal reasoning parts.
 */
export function extractGeminiResponseText(payload: GeminiGenerateResponse): string {
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((part) => part.thought !== true && typeof part.text === "string")
    .map((part) => part.text ?? "")
    .join("");
}

/**
 * Calls Google Gemini directly via `generativelanguage.googleapis.com` using `GEMINI_API_KEY`.
 */
export async function generateWithGemini(options: {
  apiKey: string;
  systemInstruction: string;
  userText: string;
  file?: GeminiInlineFile | undefined;
  responseMimeType?: "application/json" | "text/plain";
  maxOutputTokens?: number;
  model?: string;
}): Promise<string> {
  const model = options.model?.trim() || GEMINI_MODEL;
  const parts: GeminiPart[] = [{ text: options.userText }];
  if (options.file) {
    const parsed = parseBase64DataUrl(options.file.dataUrl, options.file.mimeType);
    parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
  }

  const generationConfig: Record<string, unknown> = {};
  if (options.responseMimeType) {
    generationConfig["responseMimeType"] = options.responseMimeType;
  }
  if (typeof options.maxOutputTokens === "number") {
    generationConfig["maxOutputTokens"] = options.maxOutputTokens;
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": options.apiKey.trim(),
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: options.systemInstruction }] },
        contents: [{ role: "user", parts }],
        ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
      }),
    },
  );

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`Gemini request failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }

  const payload = (await response.json()) as GeminiGenerateResponse;
  return extractGeminiResponseText(payload);
}
