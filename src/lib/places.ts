import { AUSTRALIAN_STATES, DAYS } from "@/lib/format";

export type OpeningHourDraft = {
  day_of_week: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
  second_open_time: string | null;
  second_close_time: string | null;
};

export type GooglePlaceDetails = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  addressComponents?: Array<{
    longText?: string;
    shortText?: string;
    types?: string[];
  }>;
  internationalPhoneNumber?: string;
  nationalPhoneNumber?: string;
  primaryTypeDisplayName?: { text?: string };
  editorialSummary?: { text?: string };
  takeout?: boolean;
  delivery?: boolean;
  reservable?: boolean;
  regularOpeningHours?: {
    periods?: Array<{
      open?: { day?: number; hour?: number; minute?: number };
      close?: { day?: number; hour?: number; minute?: number };
    }>;
  };
};

export type ParsedGooglePlace = {
  placeId: string;
  name: string;
  phone: string;
  address_line1: string;
  suburb: string;
  state: (typeof AUSTRALIAN_STATES)[number];
  postcode: string;
  cuisine_type: string;
  description: string;
  pickup_enabled: boolean;
  delivery_enabled: boolean;
  reservations_enabled: boolean;
  opening_hours: OpeningHourDraft[] | null;
};

function findComponent(components: GooglePlaceDetails["addressComponents"], ...types: string[]) {
  return components?.find((c) => c.types?.some((t) => types.includes(t)));
}

function padTime(hour = 0, minute = 0) {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function normaliseAuPhone(raw?: string | null) {
  if (!raw) return "";
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("61") && digits.length === 11) {
    return `+${digits}`;
  }
  if (digits.startsWith("0") && digits.length === 10) {
    return `+61${digits.slice(1)}`;
  }
  return trimmed;
}

export function parseOpeningHours(
  periods?: NonNullable<GooglePlaceDetails["regularOpeningHours"]>["periods"],
): OpeningHourDraft[] | null {
  if (!periods?.length) return null;

  // Google represents 24/7 with a single period that has no close field.
  if (periods.length === 1 && periods[0]?.open && !periods[0].close) {
    return DAYS.map((_, day) => ({
      day_of_week: day,
      is_closed: false,
      open_time: "00:00",
      close_time: "23:59",
      second_open_time: null,
      second_close_time: null,
    }));
  }

  const byDay = new Map<number, Array<{ open: string; close: string }>>();
  for (const period of periods) {
    const day = period.open?.day;
    if (day === undefined || day < 0 || day > 6) continue;
    const open = padTime(period.open?.hour ?? 0, period.open?.minute ?? 0);
    const close = period.close
      ? padTime(period.close.hour ?? 23, period.close.minute ?? 59)
      : "23:59";
    const list = byDay.get(day) ?? [];
    list.push({ open, close });
    byDay.set(day, list);
  }

  return DAYS.map((_, day) => {
    const slots = (byDay.get(day) ?? []).sort((a, b) => a.open.localeCompare(b.open));
    if (!slots.length) {
      return {
        day_of_week: day,
        is_closed: true,
        open_time: null,
        close_time: null,
        second_open_time: null,
        second_close_time: null,
      };
    }
    const [first, second] = slots;
    return {
      day_of_week: day,
      is_closed: false,
      open_time: first!.open,
      close_time: first!.close,
      second_open_time: second?.open ?? null,
      second_close_time: second?.close ?? null,
    };
  });
}

export function parseGooglePlace(place: GooglePlaceDetails): ParsedGooglePlace {
  const components = place.addressComponents ?? [];
  const streetNumber = findComponent(components, "street_number")?.longText ?? "";
  const route = findComponent(components, "route")?.longText ?? "";
  const addressLine1 =
    [streetNumber, route].filter(Boolean).join(" ").trim() ||
    place.formattedAddress?.split(",")[0]?.trim() ||
    "";
  const suburb =
    findComponent(components, "locality", "sublocality_level_1", "postal_town")?.longText ?? "";
  const rawState =
    findComponent(components, "administrative_area_level_1")?.shortText?.toUpperCase() ?? "VIC";
  const state = (AUSTRALIAN_STATES as readonly string[]).includes(rawState)
    ? (rawState as (typeof AUSTRALIAN_STATES)[number])
    : "VIC";
  const rawPostcode = findComponent(components, "postal_code")?.longText ?? "";
  const postcode = /^\d{4}$/.test(rawPostcode) ? rawPostcode : "";

  return {
    placeId: place.id ?? "",
    name: place.displayName?.text?.trim() ?? "",
    phone: normaliseAuPhone(place.internationalPhoneNumber ?? place.nationalPhoneNumber),
    address_line1: addressLine1,
    suburb,
    state,
    postcode,
    cuisine_type: place.primaryTypeDisplayName?.text?.trim() ?? "",
    description: place.editorialSummary?.text?.trim() ?? "",
    pickup_enabled: place.takeout ?? true,
    delivery_enabled: place.delivery ?? false,
    reservations_enabled: place.reservable ?? true,
    opening_hours: parseOpeningHours(place.regularOpeningHours?.periods),
  };
}
