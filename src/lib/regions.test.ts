import { describe, expect, it } from "vitest";
import {
  COUNTRY_PREFIXES,
  DEFAULT_REGION,
  PUBLIC_MARKETING_PATHS,
  REGIONS,
  applyRegionalPlanPrices,
  buildAbsoluteUrl,
  buildAdminRegionalPriceRows,
  buildSeoHead,
  detectSuggestedRegion,
  getRegionByCode,
  getRegionFromPathname,
  localizePath,
  renderRobotsTxt,
  renderSitemapXml,
  stripCountryPrefix,
  validateRegionalPlanPriceInput,
} from "./regions";

describe("regions & SEO helpers", () => {
  it("supports AU root plus NZ, IN, US, UK, and CA prefixes", () => {
    expect(REGIONS.map((r) => r.code)).toEqual(["au", "nz", "in", "us", "uk", "ca"]);
    expect(COUNTRY_PREFIXES).toEqual(["nz", "in", "us", "uk", "ca"]);
    expect(DEFAULT_REGION.code).toBe("au");
    expect(DEFAULT_REGION.prefix).toBe("");
  });

  it("localizes and strips country prefixes consistently across subpaths", () => {
    expect(localizePath("/", "au")).toBe("/");
    expect(localizePath("/pricing", "au")).toBe("/pricing");
    expect(localizePath("/", "uk")).toBe("/uk");
    expect(localizePath("/pricing", "uk")).toBe("/uk/pricing");
    expect(localizePath("/solutions/website-widget#interactive-demo", "in")).toBe(
      "/in/solutions/website-widget#interactive-demo",
    );
    expect(localizePath("/uk/book?plan=complete", "ca")).toBe("/ca/book?plan=complete");

    expect(stripCountryPrefix("/uk/pricing")).toBe("/pricing");
    expect(stripCountryPrefix("/uk")).toBe("/");
    expect(stripCountryPrefix("/au/pricing")).toBe("/pricing");
    expect(getRegionFromPathname("/nz/contact").code).toBe("nz");
    expect(getRegionFromPathname("/pricing").code).toBe("au");
  });

  it("builds self-referencing canonical and full 7-tag hreflang cluster", () => {
    const uk = getRegionByCode("uk");
    const head = buildSeoHead({
      region: uk,
      basePath: "/pricing",
      title: "Pricing | 3onShift UK",
      description: "UK GBP pricing",
      origin: "https://3onshift.com",
    });

    const canonical = head.links.find((l) => l.rel === "canonical");
    expect(canonical?.href).toBe("https://3onshift.com/uk/pricing");

    const alternates = head.links.filter(
      (l): l is { rel: string; hrefLang: string; href: string } =>
        l.rel === "alternate" && "hrefLang" in l,
    );
    expect(alternates).toHaveLength(7);
    expect(alternates.find((l) => l.hrefLang === "en-GB")?.href).toBe(
      "https://3onshift.com/uk/pricing",
    );
    expect(alternates.find((l) => l.hrefLang === "en-AU")?.href).toBe(
      "https://3onshift.com/pricing",
    );
    expect(alternates.find((l) => l.hrefLang === "x-default")?.href).toBe(
      "https://3onshift.com/pricing",
    );
    expect(buildAbsoluteUrl("/", uk, "https://3onshift.com")).toBe("https://3onshift.com/uk");
  });

  it("generates robots.txt excluding portal/auth paths and valid 48-URL sitemap.xml", () => {
    const robots = renderRobotsTxt("https://3onshift.com");
    expect(robots).toContain("Disallow: /dashboard");
    expect(robots).toContain("Disallow: /auth");
    expect(robots).toContain("Sitemap: https://3onshift.com/sitemap.xml");

    const sitemap = renderSitemapXml("https://3onshift.com");
    const urlCount = (sitemap.match(/<url>/g) ?? []).length;
    expect(urlCount).toBe(PUBLIC_MARKETING_PATHS.length * REGIONS.length);
    expect(sitemap).toContain("<loc>https://3onshift.com/</loc>");
    expect(sitemap).toContain("<loc>https://3onshift.com/uk/pricing</loc>");
    expect(sitemap).toContain("<loc>https://3onshift.com/in/book</loc>");
    expect(sitemap).toContain('hreflang="x-default"');
  });

  it("detects visitor timezone and language hints cleanly", () => {
    expect(detectSuggestedRegion({ timeZone: "Europe/London" })?.code).toBe("uk");
    expect(detectSuggestedRegion({ timeZone: "Asia/Kolkata" })?.code).toBe("in");
    expect(detectSuggestedRegion({ timeZone: "Pacific/Auckland" })?.code).toBe("nz");
    expect(detectSuggestedRegion({ language: "en-CA" })?.code).toBe("ca");
  });

  it("applies custom country plan prices dynamically across plans, ranges, SEO schema, and admin rows", () => {
    const uk = applyRegionalPlanPrices(getRegionByCode("uk"), {
      uk: { starterCents: 5500, growthCents: 7500, completeCents: 9500, taxLabel: "incl. VAT" },
    });
    expect(uk.plans.starter.formatted).toBe("£55 GBP");
    expect(uk.plans.complete.shortFormatted).toBe("£95");
    expect(uk.priceRangeLabel).toBe("£55–£95 GBP/mo");
    expect(uk.taxLabel).toBe("incl. VAT");

    const india = applyRegionalPlanPrices(getRegionByCode("in"), {
      in: { starterCents: 549900, growthCents: 699900, completeCents: 849900, taxLabel: "+ GST" },
    });
    expect(india.plans.starter.formatted).toBe("₹5,499 INR");
    expect(india.plans.complete.amount).toBe(8499);

    const head = buildSeoHead({
      region: uk,
      basePath: "/pricing",
      title: "Pricing",
      description: "UK Pricing",
    });
    expect(head.scripts[0]?.children).toContain('"lowPrice":"55"');
    expect(head.scripts[0]?.children).toContain('"highPrice":"95"');

    const rows = buildAdminRegionalPriceRows({ uk: { starterCents: 5500, growthCents: 7500, completeCents: 9500 } });
    expect(rows.find((r) => r.regionCode === "uk")?.completeCents).toBe(9500);

    const invalid = validateRegionalPlanPriceInput({
      regionCode: "us",
      starterCents: 9000,
      growthCents: 7000,
      completeCents: 10000,
    });
    expect(invalid.ok).toBe(false);
  });
});
