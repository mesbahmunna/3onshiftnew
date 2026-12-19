import { describe, expect, it } from "vitest";
import {
  buildRestaurantSlug,
  generateTemporaryPassword,
  resolvePublicSignInUrl,
} from "./admin-packages.server";

describe("admin provisioning helpers", () => {
  it("generates distinct high-entropy temporary passwords", () => {
    const a = generateTemporaryPassword();
    const b = generateTemporaryPassword();
    expect(a).toHaveLength(16);
    expect(b).toHaveLength(16);
    expect(a).not.toBe(b);
  });

  it("builds unique URL-safe slugs for restaurants", () => {
    const slug = buildRestaurantSlug("Fiori Cucina & Bar");
    expect(slug).toMatch(/^fiori-cucina-bar-[a-f0-9]{6}$/);
  });

  it("resolves sign-in URLs cleanly and falls back on unsafe origins", () => {
    expect(resolvePublicSignInUrl("https://3onshift.com/")).toBe("https://3onshift.com/auth");
    expect(resolvePublicSignInUrl("http://localhost:4173")).toBe("http://localhost:4173/auth");
    expect(resolvePublicSignInUrl("javascript:alert(1)")).toMatch(/^https:\/\/.+\/auth$/);
  });
});
