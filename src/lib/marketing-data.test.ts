import { describe, expect, it } from "vitest";
import {
  COMPARISON_ROWS,
  CONTACT_TOPICS,
  PRICING_TIERS,
  SOLUTIONS,
  findSolutionBySlug,
} from "./marketing-data";

describe("marketing-data", () => {
  it("defines unique solution slugs, clean service titles, and valid cross-links", () => {
    const slugs = new Set(SOLUTIONS.map((s) => s.slug));
    expect(slugs.size).toBe(SOLUTIONS.length);
    for (const sol of SOLUTIONS) {
      expect(sol.to).toBe(`/solutions/${sol.slug}`);
      expect(sol.metrics.length).toBeGreaterThanOrEqual(3);
      expect(sol.comparison.beforePoints.length).toBeGreaterThanOrEqual(3);
      expect(sol.comparison.afterPoints.length).toBeGreaterThanOrEqual(3);
      expect(sol.capabilities.length).toBeGreaterThanOrEqual(3);
      expect(sol.workflow.length).toBeGreaterThanOrEqual(3);
      expect(sol.faqs.length).toBeGreaterThanOrEqual(4);
      for (const rel of sol.related) {
        expect(findSolutionBySlug(rel)).toBeDefined();
      }
    }
  });

  it("exposes Starter ($99), Growth ($129), Complete ($159 AUD), comparison rows, and contact topics", () => {
    expect(PRICING_TIERS.map((t) => t.name)).toEqual(["Starter", "Growth", "Complete"]);
    expect(PRICING_TIERS.map((t) => t.priceLabel)).toEqual(["$99 AUD", "$129 AUD", "$159 AUD"]);
    expect(PRICING_TIERS.every((t) => t.ctaLabel === "Contact us")).toBe(true);
    expect(PRICING_TIERS.some((t) => t.recommended)).toBe(true);
    expect(COMPARISON_ROWS.length).toBeGreaterThan(5);
    expect(CONTACT_TOPICS.map((t) => t.value)).toContain("demo");
  });
});
