import { describe, expect, it } from "vitest";
import {
  adminCan,
  auditDetailLines,
  canBlockUser,
  canChangeAdminLevel,
  changedFields,
  filterAdminRestaurants,
  matchesUserFilter,
  resolveStateTimezone,
  setupChecklist,
} from "./admin";

const sample = [
  {
    name: "Fiori Cucina",
    suburb: "Fitzroy",
    state: "VIC",
    postcode: "3065",
    slug: "fiori-cucina",
    phone_number: "+61390001111",
    is_live: true,
    ai_paused: false,
  },
  {
    name: "Harbour Bites",
    suburb: "Manly",
    state: "NSW",
    postcode: "2095",
    slug: "harbour-bites",
    phone_number: null,
    is_live: false,
    ai_paused: true,
  },
];

describe("filterAdminRestaurants", () => {
  it("filters by search query, state, and status", () => {
    expect(filterAdminRestaurants(sample, { search: "fitzroy" })).toHaveLength(1);
    expect(filterAdminRestaurants(sample, { state: "NSW" })).toHaveLength(1);
    expect(filterAdminRestaurants(sample, { status: "live" })).toHaveLength(1);
    expect(filterAdminRestaurants(sample, { status: "paused" })).toHaveLength(1);
    expect(filterAdminRestaurants(sample, { status: "no_phone" })).toHaveLength(1);
    expect(filterAdminRestaurants(sample, { status: "setup" })).toHaveLength(1);
    expect(
      filterAdminRestaurants(
        sample.map((row, i) => ({ ...row, ghlConnected: i === 0 })),
        { status: "no_ghl" },
      ),
    ).toHaveLength(1);
  });
});

describe("admin levels", () => {
  it("lets support fix restaurants but not delete them, manage admins or see finance", () => {
    expect(adminCan("support", "support")).toBe(true);
    expect(adminCan("support", "delete_restaurant")).toBe(false);
    expect(adminCan("support", "manage_admins")).toBe(false);
    expect(adminCan("support", "finance")).toBe(false);
    expect(adminCan("support", "platform_settings")).toBe(false);
    expect(adminCan("full", "platform_settings")).toBe(true);
    expect(adminCan("full", "delete_restaurant")).toBe(true);
    expect(adminCan("full", "manage_admins")).toBe(true);
    expect(adminCan("full", "finance")).toBe(true);
  });

  it("never lets the last full admin be removed or made support", () => {
    expect(canChangeAdminLevel(1, "full", null)).toBe(false);
    expect(canChangeAdminLevel(1, "full", "support")).toBe(false);
    expect(canChangeAdminLevel(2, "full", null)).toBe(true);
    expect(canChangeAdminLevel(1, "support", null)).toBe(true);
    expect(canChangeAdminLevel(1, null, "support")).toBe(true);
    expect(canChangeAdminLevel(1, null, "full")).toBe(true);
  });

  it("lets only a full admin block another admin", () => {
    expect(canBlockUser("support", true)).toBe(false);
    expect(canBlockUser("support", false)).toBe(true);
    expect(canBlockUser("full", true)).toBe(true);
  });
});

describe("changedFields", () => {
  it("records only the fields that changed, with before and after", () => {
    expect(
      changedFields(
        { name: "Fiori", ai_paused: false, greeting: "Hi" },
        { name: "Fiori", ai_paused: true, greeting: undefined },
      ),
    ).toEqual({ ai_paused: { from: false, to: true } });
  });
});

describe("auditDetailLines", () => {
  it("shows each recorded change as before and after", () => {
    expect(auditDetailLines({ changes: { ai_paused: { from: false, to: true } } })).toEqual([
      "Ai paused: off → on",
    ]);
    expect(auditDetailLines({ from: "new", to: "accepted" })).toEqual(["new → accepted"]);
  });
});

describe("resolveStateTimezone", () => {
  it("maps AU state to timezone", () => {
    expect(resolveStateTimezone("WA")).toBe("Australia/Perth");
    expect(resolveStateTimezone("NSW")).toBe("Australia/Sydney");
  });
});

describe("setupChecklist", () => {
  it("marks each setup step done only when the restaurant has it", () => {
    const steps = setupChecklist({
      hasDetails: true,
      hoursDays: 0,
      menuItems: 12,
      hasNumber: true,
      hadPhoneCall: false,
      isLive: false,
    });
    expect(steps.filter((step) => step.done).map((step) => step.label)).toEqual([
      "Address",
      "Menu",
      "AI number",
    ]);

    const ghlSteps = setupChecklist({
      hasDetails: true,
      hoursDays: 7,
      menuItems: 2,
      hasNumber: false,
      hasGhl: true,
      hadPhoneCall: false,
      isLive: false,
    });
    expect(ghlSteps.filter((step) => step.done).map((step) => step.label)).toEqual([
      "Address",
      "Opening hours",
      "Menu",
      "GoHighLevel",
    ]);
  });
});

describe("payout filter", () => {
  it("keeps only restaurants in the chosen payout state", () => {
    const rows = sample.map((row, index) => ({
      ...row,
      payoutState: index === 0 ? "ready" : "not_started",
    }));
    expect(filterAdminRestaurants(rows, { payout: "ready" })).toHaveLength(1);
    expect(filterAdminRestaurants(rows, { payout: "all" })).toHaveLength(2);
  });
});

describe("matchesUserFilter", () => {
  const user = { isPlatformAdmin: false, disabled: true, lastSignInAt: null, memberships: [] };
  it("finds blocked users, users who never signed in and users with no restaurant", () => {
    expect(matchesUserFilter(user, "blocked")).toBe(true);
    expect(matchesUserFilter(user, "never_signed_in")).toBe(true);
    expect(matchesUserFilter(user, "no_restaurant")).toBe(true);
    expect(matchesUserFilter(user, "owners")).toBe(false);
    expect(
      matchesUserFilter(
        {
          ...user,
          disabled: false,
          lastSignInAt: "2026-12-01T00:00:00Z",
          memberships: [{ role: "owner" }],
        },
        "no_restaurant",
      ),
    ).toBe(false);
  });
});
