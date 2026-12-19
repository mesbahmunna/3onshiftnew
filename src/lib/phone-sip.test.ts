import { describe, expect, it } from "vitest";
import {
  buildSipDialUri,
  signPhoneBridgeToken,
  verifyPhoneBridgeToken,
} from "./phone-sip.server";

const SECRET = "test-sip-bridge-secret-123456";

describe("phone SIP bridge tokens", () => {
  it("signs and verifies a valid bridge token", async () => {
    const token = await signPhoneBridgeToken(
      {
        callId: "call-1",
        restaurantId: "rest-1",
        callSid: "CA0123456789abcdef0123456789abcdef",
      },
      60_000,
      SECRET,
    );
    const verified = await verifyPhoneBridgeToken(token, SECRET);
    expect(verified).toMatchObject({
      callId: "call-1",
      restaurantId: "rest-1",
      callSid: "CA0123456789abcdef0123456789abcdef",
    });
  });

  it("rejects tampered tokens and wrong secrets", async () => {
    const token = await signPhoneBridgeToken(
      { callId: "call-1", restaurantId: "rest-1", callSid: "CA123" },
      60_000,
      SECRET,
    );
    expect(await verifyPhoneBridgeToken(`${token}x`, SECRET)).toBeNull();
    expect(await verifyPhoneBridgeToken(token, "wrong-secret-0123456789")).toBeNull();
  });

  it("rejects expired tokens", async () => {
    const token = await signPhoneBridgeToken(
      { callId: "call-1", restaurantId: "rest-1", callSid: "CA123" },
      -1_000,
      SECRET,
    );
    expect(await verifyPhoneBridgeToken(token, SECRET)).toBeNull();
  });

  it("appends X-3onShift-Token cleanly onto a SIP URI", () => {
    expect(buildSipDialUri("sip:calls@sip.3onshift.com;transport=tls", "abc.def")).toBe(
      "sip:calls@sip.3onshift.com;transport=tls?X-3onShift-Token=abc.def",
    );
    expect(buildSipDialUri("sip:calls@sip.3onshift.com?region=au1", "a+b/c=")).toBe(
      "sip:calls@sip.3onshift.com?region=au1&X-3onShift-Token=a%2Bb%2Fc%3D",
    );
  });
});
