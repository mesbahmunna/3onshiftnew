import { describe, expect, it } from "vitest";
import { isConnectNotEnabled, paymentsEnvFromToken, payoutState, safeReturnOrigin } from "./payout-rules";

const base = { detailsSubmitted: true, chargesEnabled: true, payoutsEnabled: true, requirementsDue: [] };

describe("payout setup state", () => {
  it("is not started without an account and incomplete until details are submitted", () => {
    expect(payoutState(null)).toBe("not_started");
    expect(payoutState({ ...base, detailsSubmitted: false })).toBe("incomplete");
  });
  it("is ready only when verified for both payments and payouts with nothing outstanding", () => {
    expect(payoutState(base)).toBe("ready");
    expect(payoutState({ ...base, payoutsEnabled: false })).toBe("in_review");
    expect(payoutState({ ...base, chargesEnabled: false })).toBe("in_review");
    expect(payoutState({ ...base, requirementsDue: ["external_account"] })).toBe("action_needed");
  });
});

describe("payments environment", () => {
  it("never treats a missing or unknown token as live", () => {
    expect(paymentsEnvFromToken("pk_test_abc")).toBe("sandbox");
    expect(paymentsEnvFromToken("pk_live_abc")).toBe("live");
    expect(paymentsEnvFromToken(undefined)).toBeNull();
    expect(paymentsEnvFromToken("sk_live_abc")).toBeNull();
  });
});

describe("provider and return address checks", () => {
  it("recognises the Connect-not-enabled refusal", () => {
    expect(isConnectNotEnabled("You can only create new accounts if you've signed up for Connect, which")).toBe(true);
    expect(isConnectNotEnabled("Invalid country")).toBe(false);
  });
  it("only returns owners to an https page or the local preview", () => {
    expect(safeReturnOrigin("https://app.example.com/x", "https://f.example")).toBe("https://app.example.com");
    expect(safeReturnOrigin("http://evil.example", "https://f.example")).toBe("https://f.example");
    expect(safeReturnOrigin("http://localhost:8080", "https://f.example")).toBe("http://localhost:8080");
    expect(safeReturnOrigin(null, "https://f.example")).toBe("https://f.example");
  });
});
