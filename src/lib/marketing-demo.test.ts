import { describe, expect, it } from "vitest";
import {
  MARKETING_DEMO_SLUG,
  demoReserveSrc,
  demoWidgetSrc,
  marketingDemoDisplay,
  parseDemoFlag,
  parseDemoMode,
} from "./marketing-demo";

describe("marketing demo", () => {
  it("never relabels the demo restaurant: it appears with its own saved details", () => {
    expect(marketingDemoDisplay({ slug: MARKETING_DEMO_SLUG, demoFlag: true, embedded: true })).toBeNull();
    expect(marketingDemoDisplay({ slug: "another-restaurant", demoFlag: true, embedded: true })).toBeNull();
  });

  it("marketing embed addresses carry the explicit demo flag", () => {
    expect(demoWidgetSrc("chat")).toBe(
      `/widget/${MARKETING_DEMO_SLUG}?color=%23F35C02&mode=chat&demo=1`,
    );
    expect(demoWidgetSrc("talk")).toContain("mode=talk&demo=1");
    expect(demoReserveSrc()).toBe(`/reserve/${MARKETING_DEMO_SLUG}?demo=1`);
    expect(parseDemoFlag("1")).toBe(true);
    expect(parseDemoFlag(1)).toBe(true);
    expect(parseDemoFlag(true)).toBe(true);
    expect(parseDemoFlag(false)).toBe(false);
    expect(parseDemoFlag("yes")).toBe(false);
    expect(parseDemoFlag(undefined)).toBe(false);
  });

  it("accepts only known demo modes", () => {
    expect(parseDemoMode("phone")).toBe("phone");
    expect(parseDemoMode("booking")).toBe("booking");
    expect(parseDemoMode("anything")).toBeUndefined();
  });
});
