import type { SubscriptionPlanId } from "@/lib/subscription-rules";

export type RegionCode = "au" | "nz" | "in" | "us" | "uk" | "ca";
export type CountryPrefixSlug = Exclude<RegionCode, "au">;

export const COUNTRY_PREFIXES: readonly CountryPrefixSlug[] = ["nz", "in", "us", "uk", "ca"];

export const PUBLIC_MARKETING_PATHS = [
  "/",
  "/solutions",
  "/solutions/ai-phone-receptionist",
  "/solutions/website-widget",
  "/solutions/table-reservations",
  "/pricing",
  "/contact",
  "/book",
  "/demo",
] as const;

const viteSiteEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
const serverSiteUrl =
  typeof process !== "undefined" && process.env
    ? process.env["SITE_URL"] ||
      process.env["APP_URL"] ||
      (process.env["VERCEL_PROJECT_PRODUCTION_URL"]
        ? `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`
        : undefined)
    : undefined;

export const PUBLIC_SITE_ORIGIN = (
  viteSiteEnv?.["VITE_SITE_URL"] ||
  viteSiteEnv?.["VITE_APP_URL"] ||
  serverSiteUrl ||
  "https://3onshift.com"
).replace(/\/+$/, "");

export type RegionalPlanPrice = {
  amount: number;
  cents: number;
  formatted: string;
  shortFormatted: string;
};

export type RegionalPlanOverride = {
  starterCents: number;
  growthCents: number;
  completeCents: number;
  taxLabel?: string | undefined;
};

export type RegionalPricingOverrides = Partial<Record<RegionCode, RegionalPlanOverride>>;

export type RegionalAdminPriceRow = {
  regionCode: RegionCode;
  name: string;
  shortLabel: string;
  currency: RegionConfig["currency"];
  currencySymbol: RegionConfig["currencySymbol"];
  starterCents: number;
  growthCents: number;
  completeCents: number;
  taxLabel: string;
};

export type RegionVoiceOption = {
  id:
    | "en-AU:coral"
    | "en-AU:cedar"
    | "en-GB:sage"
    | "en-GB:ballad"
    | "en-US:alloy"
    | "en-US:echo"
    | "en-IN:shimmer"
    | "en-IN:ash";
  label: string;
};

export type RegionConfig = {
  code: RegionCode;
  prefix: "" | `/${CountryPrefixSlug}`;
  name: string;
  shortLabel: string;
  hreflang: string;
  ogLocale: string;
  currency: "AUD" | "NZD" | "INR" | "USD" | "GBP" | "CAD";
  currencySymbol: "$" | "₹" | "£";
  taxLabel: string;
  priceRangeLabel: string;
  plans: Record<SubscriptionPlanId, RegionalPlanPrice>;
  heroBadge: string;
  countryAdjective: string;
  cities: string;
  sampleCity: string;
  samplePostal: string;
  pickupWord: string;
  posWord: string;
  postalWord: string;
  phoneDialPrefix: string;
  samplePhone: string;
  timezoneBadge: string;
  voiceAccentLabel: string;
  defaultVoiceId: RegionVoiceOption["id"];
  voiceOptions: readonly [RegionVoiceOption, RegionVoiceOption];
  timezonePrefixes: readonly string[];
  localePrefixes: readonly string[];
};

export const REGIONS: readonly RegionConfig[] = [
  {
    code: "au",
    prefix: "",
    name: "Australia",
    shortLabel: "AU",
    hreflang: "en-AU",
    ogLocale: "en_AU",
    currency: "AUD",
    currencySymbol: "$",
    taxLabel: "Ex GST",
    priceRangeLabel: "$99–$159 AUD/mo",
    plans: {
      starter: { amount: 99, cents: 9900, formatted: "$99 AUD", shortFormatted: "$99" },
      growth: { amount: 129, cents: 12900, formatted: "$129 AUD", shortFormatted: "$129" },
      complete: { amount: 159, cents: 15900, formatted: "$159 AUD", shortFormatted: "$159" },
    },
    heroBadge: "Built in Australia. Serving restaurants globally.",
    countryAdjective: "Australian",
    cities: "Melbourne, Sydney, Brisbane, Perth, and Adelaide",
    sampleCity: "Melbourne, VIC",
    samplePostal: "3000",
    pickupWord: "pickup",
    posWord: "POS",
    postalWord: "postcode",
    phoneDialPrefix: "+61",
    samplePhone: "+61 412 000 201",
    timezoneBadge: "AEST / AEDT / AWST",
    voiceAccentLabel: "Australian English",
    defaultVoiceId: "en-AU:coral",
    voiceOptions: [
      { id: "en-AU:coral", label: "Coral · AU Female" },
      { id: "en-AU:cedar", label: "Cedar · AU Male" },
    ],
    timezonePrefixes: ["Australia/"],
    localePrefixes: ["en-AU"],
  },
  {
    code: "nz",
    prefix: "/nz",
    name: "New Zealand",
    shortLabel: "NZ",
    hreflang: "en-NZ",
    ogLocale: "en_NZ",
    currency: "NZD",
    currencySymbol: "$",
    taxLabel: "Ex GST",
    priceRangeLabel: "$109–$169 NZD/mo",
    plans: {
      starter: { amount: 109, cents: 10900, formatted: "$109 NZD", shortFormatted: "$109" },
      growth: { amount: 139, cents: 13900, formatted: "$139 NZD", shortFormatted: "$139" },
      complete: { amount: 169, cents: 16900, formatted: "$169 NZD", shortFormatted: "$169" },
    },
    heroBadge: "Built in Australia. Ready for New Zealand hospitality.",
    countryAdjective: "New Zealand",
    cities: "Auckland, Wellington, Christchurch, and Queenstown",
    sampleCity: "Auckland",
    samplePostal: "1010",
    pickupWord: "pick up",
    posWord: "EFTPOS & POS",
    postalWord: "postcode",
    phoneDialPrefix: "+64",
    samplePhone: "+64 21 000 201",
    timezoneBadge: "NZST / NZDT",
    voiceAccentLabel: "ANZ English",
    defaultVoiceId: "en-AU:coral",
    voiceOptions: [
      { id: "en-AU:coral", label: "Coral · ANZ Female" },
      { id: "en-AU:cedar", label: "Cedar · ANZ Male" },
    ],
    timezonePrefixes: ["Pacific/Auckland", "Pacific/Chatham"],
    localePrefixes: ["en-NZ"],
  },
  {
    code: "in",
    prefix: "/in",
    name: "India",
    shortLabel: "IN",
    hreflang: "en-IN",
    ogLocale: "en_IN",
    currency: "INR",
    currencySymbol: "₹",
    taxLabel: "+ GST",
    priceRangeLabel: "₹4,999–₹7,999 INR/mo",
    plans: {
      starter: { amount: 4999, cents: 499900, formatted: "₹4,999 INR", shortFormatted: "₹4,999" },
      growth: { amount: 6499, cents: 649900, formatted: "₹6,499 INR", shortFormatted: "₹6,499" },
      complete: { amount: 7999, cents: 799900, formatted: "₹7,999 INR", shortFormatted: "₹7,999" },
    },
    heroBadge: "Built for busy kitchens across India.",
    countryAdjective: "Indian",
    cities: "Mumbai, Bengaluru, Delhi NCR, Hyderabad, and Pune",
    sampleCity: "Bengaluru",
    samplePostal: "560001",
    pickupWord: "takeaway",
    posWord: "POS & kitchen printer",
    postalWord: "PIN code",
    phoneDialPrefix: "+91",
    samplePhone: "+91 98200 00201",
    timezoneBadge: "IST (UTC+5:30)",
    voiceAccentLabel: "Indian English & Hindi",
    defaultVoiceId: "en-IN:shimmer",
    voiceOptions: [
      { id: "en-IN:shimmer", label: "Shimmer · IN Female" },
      { id: "en-IN:ash", label: "Ash · IN Male" },
    ],
    timezonePrefixes: ["Asia/Kolkata", "Asia/Calcutta"],
    localePrefixes: ["en-IN", "hi-IN", "bn-IN"],
  },
  {
    code: "us",
    prefix: "/us",
    name: "United States",
    shortLabel: "US",
    hreflang: "en-US",
    ogLocale: "en_US",
    currency: "USD",
    currencySymbol: "$",
    taxLabel: "per venue / mo",
    priceRangeLabel: "$65–$105 USD/mo",
    plans: {
      starter: { amount: 65, cents: 6500, formatted: "$65 USD", shortFormatted: "$65" },
      growth: { amount: 85, cents: 8500, formatted: "$85 USD", shortFormatted: "$85" },
      complete: { amount: 105, cents: 10500, formatted: "$105 USD", shortFormatted: "$105" },
    },
    heroBadge: "Built for high-volume US restaurants & takeout kitchens.",
    countryAdjective: "US",
    cities: "New York, Chicago, Austin, Los Angeles, and Miami",
    sampleCity: "Austin, TX",
    samplePostal: "78701",
    pickupWord: "carryout",
    posWord: "POS",
    postalWord: "ZIP code",
    phoneDialPrefix: "+1",
    samplePhone: "+1 (512) 555-0142",
    timezoneBadge: "ET / CT / MT / PT",
    voiceAccentLabel: "American English",
    defaultVoiceId: "en-US:alloy",
    voiceOptions: [
      { id: "en-US:alloy", label: "Alloy · US Female" },
      { id: "en-US:echo", label: "Echo · US Male" },
    ],
    timezonePrefixes: ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Phoenix", "Pacific/Honolulu"],
    localePrefixes: ["en-US"],
  },
  {
    code: "uk",
    prefix: "/uk",
    name: "United Kingdom",
    shortLabel: "UK",
    hreflang: "en-GB",
    ogLocale: "en_GB",
    currency: "GBP",
    currencySymbol: "£",
    taxLabel: "excl. VAT",
    priceRangeLabel: "£49–£79 GBP/mo",
    plans: {
      starter: { amount: 49, cents: 4900, formatted: "£49 GBP", shortFormatted: "£49" },
      growth: { amount: 65, cents: 6500, formatted: "£65 GBP", shortFormatted: "£65" },
      complete: { amount: 79, cents: 7900, formatted: "£79 GBP", shortFormatted: "£79" },
    },
    heroBadge: "AI ordering & bookings tailored for UK hospitality.",
    countryAdjective: "UK",
    cities: "London, Manchester, Birmingham, Edinburgh, and Leeds",
    sampleCity: "London",
    samplePostal: "SW1A 1AA",
    pickupWord: "collection",
    posWord: "EPOS",
    postalWord: "postcode",
    phoneDialPrefix: "+44",
    samplePhone: "+44 7700 900201",
    timezoneBadge: "GMT / BST",
    voiceAccentLabel: "British English",
    defaultVoiceId: "en-GB:sage",
    voiceOptions: [
      { id: "en-GB:sage", label: "Sage · UK Female" },
      { id: "en-GB:ballad", label: "Ballad · UK Male" },
    ],
    timezonePrefixes: ["Europe/London"],
    localePrefixes: ["en-GB"],
  },
  {
    code: "ca",
    prefix: "/ca",
    name: "Canada",
    shortLabel: "CA",
    hreflang: "en-CA",
    ogLocale: "en_CA",
    currency: "CAD",
    currencySymbol: "$",
    taxLabel: "+ applicable tax",
    priceRangeLabel: "$89–$149 CAD/mo",
    plans: {
      starter: { amount: 89, cents: 8900, formatted: "$89 CAD", shortFormatted: "$89" },
      growth: { amount: 119, cents: 11900, formatted: "$119 CAD", shortFormatted: "$119" },
      complete: { amount: 149, cents: 14900, formatted: "$149 CAD", shortFormatted: "$149" },
    },
    heroBadge: "AI ordering & reservations built for Canadian restaurants.",
    countryAdjective: "Canadian",
    cities: "Toronto, Vancouver, Montreal, Calgary, and Ottawa",
    sampleCity: "Toronto, ON",
    samplePostal: "M5V 2T6",
    pickupWord: "takeout",
    posWord: "POS",
    postalWord: "postal code",
    phoneDialPrefix: "+1",
    samplePhone: "+1 (416) 555-0142",
    timezoneBadge: "ET / PT / MT / CT",
    voiceAccentLabel: "North American English",
    defaultVoiceId: "en-US:alloy",
    voiceOptions: [
      { id: "en-US:alloy", label: "Alloy · NA Female" },
      { id: "en-US:echo", label: "Echo · NA Male" },
    ],
    timezonePrefixes: ["America/Toronto", "America/Vancouver", "America/Edmonton", "America/Winnipeg", "America/Halifax"],
    localePrefixes: ["en-CA", "fr-CA"],
  },
] as const;

export const DEFAULT_REGION: RegionConfig = REGIONS[0]!;

export function isCountryPrefixSlug(value: string | undefined): value is CountryPrefixSlug {
  return (COUNTRY_PREFIXES as readonly string[]).includes((value ?? "").toLowerCase());
}

export function parseRegionCode(code: string | undefined): RegionCode | null {
  const normalized = (code ?? "").toLowerCase();
  return REGIONS.some((r) => r.code === normalized) ? (normalized as RegionCode) : null;
}

export function getRegionByCode(code: string | undefined): RegionConfig {
  const normalized = (code ?? "").toLowerCase();
  return REGIONS.find((r) => r.code === normalized) ?? DEFAULT_REGION;
}

export function resolveRegionFromHeadMatches(
  code: string | undefined,
  matches: readonly { loaderData?: unknown }[] | undefined,
): RegionConfig {
  const base = getRegionByCode(code);
  const rootData = matches?.[0]?.loaderData as
    | { regionalOverrides?: RegionalPricingOverrides | undefined }
    | undefined;
  return applyRegionalPlanPrices(base, rootData?.regionalOverrides);
}

export const REGIONAL_PRICE_BOUNDS = {
  minCents: 100, // 1 major unit (e.g. $1 / £1 / ₹1)
  maxCents: 100_000_000, // 1,000,000 major units
} as const;

export function formatRegionalPlanPrice(
  cents: number,
  currencySymbol: RegionConfig["currencySymbol"],
  currency: RegionConfig["currency"],
): RegionalPlanPrice {
  const major = cents / 100;
  const whole = cents % 100 === 0;
  const numberText = major.toLocaleString(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const shortFormatted = `${currencySymbol}${numberText}`;
  return {
    amount: Number(major.toFixed(2)),
    cents,
    formatted: `${shortFormatted} ${currency}`,
    shortFormatted,
  };
}

export function validateRegionalPlanPriceInput(input: {
  regionCode: string;
  starterCents: number;
  growthCents: number;
  completeCents: number;
  taxLabel?: string | undefined;
}):
  | {
      ok: true;
      value: {
        regionCode: RegionCode;
        starterCents: number;
        growthCents: number;
        completeCents: number;
        taxLabel: string;
      };
    }
  | { ok: false; error: string } {
  const regionCode = parseRegionCode(input.regionCode);
  if (!regionCode) {
    return { ok: false, error: "Unsupported country code." };
  }
  const region = getRegionByCode(regionCode);
  const checks: [string, number][] = [
    ["Starter", input.starterCents],
    ["Growth", input.growthCents],
    ["Complete", input.completeCents],
  ];
  for (const [label, cents] of checks) {
    if (!Number.isInteger(cents)) {
      return { ok: false, error: `${label} price must be a whole number of minor units.` };
    }
    if (cents < REGIONAL_PRICE_BOUNDS.minCents || cents > REGIONAL_PRICE_BOUNDS.maxCents) {
      return {
        ok: false,
        error: `${label} price for ${region.name} must be between ${region.currencySymbol}1 and ${region.currencySymbol}1,000,000.`,
      };
    }
  }
  if (input.starterCents > input.growthCents || input.growthCents > input.completeCents) {
    return {
      ok: false,
      error: `${region.name} prices must keep Starter <= Growth <= Complete.`,
    };
  }
  const trimmedTax = (input.taxLabel ?? region.taxLabel).trim().slice(0, 40);
  if (!trimmedTax) {
    return { ok: false, error: `Tax note for ${region.name} cannot be empty.` };
  }
  return {
    ok: true,
    value: {
      regionCode,
      starterCents: input.starterCents,
      growthCents: input.growthCents,
      completeCents: input.completeCents,
      taxLabel: trimmedTax,
    },
  };
}

export function applyRegionalPlanPrices(
  region: RegionConfig,
  overrides?: RegionalPricingOverrides | null,
): RegionConfig {
  const custom = overrides?.[region.code];
  if (!custom) return region;

  const valid = validateRegionalPlanPriceInput({
    regionCode: region.code,
    starterCents: custom.starterCents,
    growthCents: custom.growthCents,
    completeCents: custom.completeCents,
    taxLabel: custom.taxLabel ?? region.taxLabel,
  });
  if (!valid.ok) return region;

  const starter = formatRegionalPlanPrice(valid.value.starterCents, region.currencySymbol, region.currency);
  const growth = formatRegionalPlanPrice(valid.value.growthCents, region.currencySymbol, region.currency);
  const complete = formatRegionalPlanPrice(valid.value.completeCents, region.currencySymbol, region.currency);

  return {
    ...region,
    taxLabel: valid.value.taxLabel,
    priceRangeLabel: `${starter.shortFormatted}–${complete.formatted}/mo`,
    plans: {
      starter,
      growth,
      complete,
    },
  };
}

export function buildAdminRegionalPriceRows(
  overrides?: RegionalPricingOverrides | null,
): RegionalAdminPriceRow[] {
  return REGIONS.map((base) => {
    const resolved = applyRegionalPlanPrices(base, overrides);
    return {
      regionCode: resolved.code,
      name: resolved.name,
      shortLabel: resolved.shortLabel,
      currency: resolved.currency,
      currencySymbol: resolved.currencySymbol,
      starterCents: resolved.plans.starter.cents,
      growthCents: resolved.plans.growth.cents,
      completeCents: resolved.plans.complete.cents,
      taxLabel: resolved.taxLabel,
    };
  });
}

export function getRegionFromPathname(pathname: string): RegionConfig {
  const segment = pathname.replace(/^\/+/, "").split("/")[0]?.toLowerCase() ?? "";
  if (isCountryPrefixSlug(segment)) {
    return getRegionByCode(segment);
  }
  return DEFAULT_REGION;
}

export function stripCountryPrefix(pathname: string): string {
  const clean = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const parts = clean.split("/").filter(Boolean);
  const first = parts[0]?.toLowerCase();
  if (first && (isCountryPrefixSlug(first) || first === "au")) {
    const rest = parts.slice(1).join("/");
    return rest ? `/${rest}` : "/";
  }
  return parts.length > 0 ? `/${parts.join("/")}` : "/";
}

export function localizePath(basePath: string, regionOrCode: RegionConfig | RegionCode): string {
  const region = typeof regionOrCode === "string" ? getRegionByCode(regionOrCode) : regionOrCode;
  const [pathPart = "/", queryOrHash] = basePath.split(/(?=[?#])/);
  const cleanBase = stripCountryPrefix(pathPart || "/");
  const prefixed =
    region.prefix === ""
      ? cleanBase
      : cleanBase === "/"
        ? region.prefix
        : `${region.prefix}${cleanBase}`;
  return queryOrHash ? `${prefixed}${queryOrHash}` : prefixed;
}

export function buildAbsoluteUrl(
  basePath: string,
  regionOrCode: RegionConfig | RegionCode,
  origin: string = PUBLIC_SITE_ORIGIN,
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const path = localizePath(basePath, regionOrCode);
  return path === "/" ? `${cleanOrigin}/` : `${cleanOrigin}${path}`;
}

export function detectSuggestedRegion(options: {
  timeZone?: string | undefined;
  language?: string | undefined;
}): RegionConfig | null {
  const tz = options.timeZone?.trim() ?? "";
  if (tz) {
    const byTz = REGIONS.find((r) => r.timezonePrefixes.some((p) => tz.startsWith(p)));
    if (byTz) return byTz;
  }
  const lang = options.language?.trim() ?? "";
  if (lang) {
    const byLocale = REGIONS.find((r) =>
      r.localePrefixes.some((p) => lang.toLowerCase() === p.toLowerCase()),
    );
    if (byLocale) return byLocale;
  }
  return null;
}

export function buildSeoHead(options: {
  region: RegionConfig;
  basePath: string;
  title: string;
  description: string;
  origin?: string | undefined;
}) {
  const origin = (options.origin ?? PUBLIC_SITE_ORIGIN).replace(/\/+$/, "");
  const canonicalUrl = buildAbsoluteUrl(options.basePath, options.region, origin);
  const defaultUrl = buildAbsoluteUrl(options.basePath, DEFAULT_REGION, origin);

  const schemaJson = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: `3onShift (${options.region.name})`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: options.description,
    url: canonicalUrl,
    areaServed: options.region.name,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: options.region.currency,
      lowPrice: String(options.region.plans.starter.amount),
      highPrice: String(options.region.plans.complete.amount),
      offerCount: "3",
    },
  });

  return {
    meta: [
      { title: options.title },
      { name: "description", content: options.description },
      { property: "og:title", content: options.title },
      { property: "og:description", content: options.description },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: options.region.ogLocale },
      { property: "og:url", content: canonicalUrl },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "canonical", href: canonicalUrl },
      ...REGIONS.map((target) => ({
        rel: "alternate",
        hrefLang: target.hreflang,
        href: buildAbsoluteUrl(options.basePath, target, origin),
      })),
      { rel: "alternate", hrefLang: "x-default", href: defaultUrl },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: schemaJson,
      },
    ],
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function renderRobotsTxt(origin: string = PUBLIC_SITE_ORIGIN): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /auth",
    "Disallow: /reset-password",
    "Disallow: /dashboard",
    "Disallow: /onboarding",
    "Disallow: /settings",
    "Disallow: /receptionist",
    "Disallow: /menu",
    "Disallow: /orders",
    "Disallow: /reservations",
    "Disallow: /platform",
    "Disallow: /widget/",
    "Disallow: /pay/",
    "Disallow: /manage/",
    "",
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    "",
  ].join("\n");
}

export function renderSitemapXml(origin: string = PUBLIC_SITE_ORIGIN): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const urls: string[] = [];

  for (const basePath of PUBLIC_MARKETING_PATHS) {
    const priority = basePath === "/" ? "1.0" : basePath === "/pricing" || basePath === "/solutions" ? "0.9" : "0.8";
    const defaultHref = escapeXml(buildAbsoluteUrl(basePath, DEFAULT_REGION, cleanOrigin));

    for (const region of REGIONS) {
      const loc = escapeXml(buildAbsoluteUrl(basePath, region, cleanOrigin));
      const alternates = [
        ...REGIONS.map((target) => {
          const altHref = escapeXml(buildAbsoluteUrl(basePath, target, cleanOrigin));
          return `    <xhtml:link rel="alternate" hreflang="${target.hreflang}" href="${altHref}" />`;
        }),
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${defaultHref}" />`,
      ].join("\n");

      urls.push(
        `  <url>\n    <loc>${loc}</loc>\n${alternates}\n    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>\n  </url>`,
      );
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}
