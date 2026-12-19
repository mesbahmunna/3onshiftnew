import { afterEach, describe, expect, it, vi } from "vitest";
import { sendSms, twilioRequest } from "./twilio.server";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Twilio regional connections", () => {
  it("sends SMS directly through US1 without changing the restaurant sender or payment link", async () => {
    vi.stubEnv("TWILIO_ACCOUNT_SID", "AC_TEST_123");
    vi.stubEnv("TWILIO_API_KEY", "SK_AU1");
    vi.stubEnv("TWILIO_API_SECRET", "secret_au1");
    vi.stubEnv("TWILIO_API_KEY_1", "SK_US1");
    vi.stubEnv("TWILIO_API_SECRET_1", "secret_us1");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ sid: "test-message", status: "queued" })));
    vi.stubGlobal("fetch", fetchMock);
    await sendSms({ from: "+61400000001", to: "+61400000002", body: "Order confirmed. Pay online: https://example.com/pay/sample" });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.twilio.com/2010-04-01/Accounts/AC_TEST_123/Messages.json",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: `Basic ${Buffer.from("SK_US1:secret_us1").toString("base64")}`,
        }),
        body: new URLSearchParams({ From: "+61400000001", To: "+61400000002", Body: "Order confirmed. Pay online: https://example.com/pay/sample" }),
      }),
    );
  });

  it("keeps voice requests on AU1", async () => {
    vi.stubEnv("TWILIO_ACCOUNT_SID", "AC_TEST_123");
    vi.stubEnv("TWILIO_API_KEY", "SK_AU1");
    vi.stubEnv("TWILIO_API_SECRET", "secret_au1");
    vi.stubEnv("TWILIO_API_KEY_1", "SK_US1");
    vi.stubEnv("TWILIO_API_SECRET_1", "secret_us1");
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await twilioRequest("GET", "/IncomingPhoneNumbers.json");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.au1.twilio.com/2010-04-01/Accounts/AC_TEST_123/IncomingPhoneNumbers.json",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: `Basic ${Buffer.from("SK_AU1:secret_au1").toString("base64")}`,
        }),
      }),
    );
  });

  it("does not fall back to AU1 or send when the SMS connection is missing", async () => {
    vi.stubEnv("TWILIO_ACCOUNT_SID", "AC_TEST_123");
    vi.stubEnv("TWILIO_API_KEY", "SK_AU1");
    vi.stubEnv("TWILIO_API_SECRET", "secret_au1");
    vi.stubEnv("TWILIO_API_KEY_1", "");
    vi.stubEnv("TWILIO_API_SECRET_1", "");
    vi.stubEnv("TWILIO_SMS_AUTH_TOKEN", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(sendSms({ from: "+61400000001", to: "+61400000002", body: "Test" })).rejects.toThrow("not connected");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
