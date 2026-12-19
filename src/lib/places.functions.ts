import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseGooglePlace, type GooglePlaceDetails } from "@/lib/places";

const PLACES_API_BASE = "https://places.googleapis.com/v1";

function getPlacesApiKey() {
  return process.env["GOOGLE_PLACES_API_KEY"]?.trim() || "";
}

async function requirePlatformAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("Platform admin access required");
}

async function callPlacesAutocomplete(apiKey: string, input: string) {
  const response = await fetch(`${PLACES_API_BASE}/places:autocomplete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
    },
    body: JSON.stringify({
      input,
      includedRegionCodes: ["AU"],
    }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Google Places error (${response.status}): ${body || response.statusText}`);
  }
  return (await response.json()) as {
    suggestions?: Array<{
      placePrediction?: {
        placeId?: string;
        text?: { text?: string };
        structuredFormat?: {
          mainText?: { text?: string };
          secondaryText?: { text?: string };
        };
      };
    }>;
  };
}

export const getPlacesStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context.userId);
    return { configured: Boolean(getPlacesApiKey()) };
  });

export const testPlacesConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePlatformAdmin(context.userId);
    const apiKey = getPlacesApiKey();
    if (!apiKey) {
      return {
        ok: false,
        message: "GOOGLE_PLACES_API_KEY is not configured in environment variables.",
      };
    }
    try {
      const data = await callPlacesAutocomplete(apiKey, "Melbourne restaurant");
      const count = data.suggestions?.length ?? 0;
      return {
        ok: true,
        message: `Connected to Google Places API (${count} test results returned).`,
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "Could not reach Google Places API",
      };
    }
  });

export const searchPlaces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ query: z.string().trim().min(2).max(120) }))
  .handler(async ({ data }) => {
    const apiKey = getPlacesApiKey();
    if (!apiKey) {
      return { configured: false, suggestions: [] };
    }
    const result = await callPlacesAutocomplete(apiKey, data.query);
    const suggestions = (result.suggestions ?? [])
      .map((item) => item.placePrediction)
      .filter((p): p is NonNullable<typeof p> => Boolean(p?.placeId))
      .map((p) => ({
        placeId: p.placeId!,
        name: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "",
        secondaryText: p.structuredFormat?.secondaryText?.text ?? "",
        text: p.text?.text ?? "",
      }));
    return { configured: true, suggestions };
  });

export const getPlaceDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ placeId: z.string().trim().min(1).max(200) }))
  .handler(async ({ data }) => {
    const apiKey = getPlacesApiKey();
    if (!apiKey) {
      throw new Error("Google Maps lookup is not configured yet.");
    }
    const fieldMask = [
      "id",
      "displayName",
      "formattedAddress",
      "addressComponents",
      "internationalPhoneNumber",
      "nationalPhoneNumber",
      "regularOpeningHours",
      "primaryTypeDisplayName",
      "editorialSummary",
      "takeout",
      "delivery",
      "reservable",
    ].join(",");
    const response = await fetch(`${PLACES_API_BASE}/places/${encodeURIComponent(data.placeId)}`, {
      method: "GET",
      headers: {
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": fieldMask,
      },
    });
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(
        `Could not load business details (${response.status}): ${body || response.statusText}`,
      );
    }
    const place = (await response.json()) as GooglePlaceDetails;
    return parseGooglePlace(place);
  });
