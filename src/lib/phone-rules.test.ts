import { describe, expect, it } from "vitest";
import { canActivateNumber, canUseReadyNumber, connectionChecks, forwardingGuide, isValidBusinessNumber, isSafeHandoverNumber, isValidTwilioSignature, missingBusinessDetails, normaliseAuNumber, phoneGreeting, twilioSignature, isPlaceholderName, resolveCustomerDetails, spokenPhoneNumber } from "./phone-rules";

describe("Australian phone numbers", () => {
  it("normalises local and international forms", () => {
    expect(normaliseAuNumber("0412 345 678")).toBe("+61412345678");
    expect(normaliseAuNumber("(03) 9123 4567")).toBe("+61391234567");
    expect(normaliseAuNumber("+61 3 9123 4567")).toBe("+61391234567");
    expect(normaliseAuNumber("+1 415 555 0100")).toBeNull();
    expect(normaliseAuNumber("12345")).toBeNull();
  });
});

describe("staff handover loop prevention", () => {
  it("rejects the AI number and the forwarded public number", () => {
    expect(isSafeHandoverNumber("03 9123 4567", "+61391234567", null)).toBe(false);
    expect(isSafeHandoverNumber("0391234567", "+61390000000", "(03) 9123 4567")).toBe(false);
    expect(isSafeHandoverNumber("0412 345 678", "+61390000000", "03 9123 4567")).toBe(true);
    expect(isSafeHandoverNumber("", "+61390000000", null)).toBe(false);
  });
});

describe("number activation gate", () => {
  const base = { number_choice: "keep" };
  it("requires an approved business check", () => {
    for (const status of ["not_started", "details_needed", "submitted", "under_review", "changes_needed", "rejected"]) {
      expect(canActivateNumber({ ...base, check_status: status }, true, false).ok).toBe(false);
    }
    expect(canActivateNumber({ ...base, check_status: "approved" }, true, false).ok).toBe(true);
  });
  it("requires accepted cost terms and never buys a second number", () => {
    expect(canActivateNumber({ ...base, check_status: "approved" }, false, false).ok).toBe(false);
    expect(canActivateNumber({ ...base, check_status: "approved" }, true, true).ok).toBe(false);
  });
});

describe("business details", () => {
  const complete = { legal_name: "Harbour Table Pty Ltd", business_number: "51 824 753 556", business_address: "12 King St, Melbourne VIC 3000", representative_name: "Jo Lee", representative_email: "jo@example.com" };
  it("accepts complete details and flags missing or PO Box details", () => {
    expect(missingBusinessDetails(complete)).toEqual([]);
    expect(missingBusinessDetails({ ...complete, business_number: "123" })).toHaveLength(1);
    expect(missingBusinessDetails({ ...complete, business_address: "PO Box 12, Melbourne" })).toHaveLength(1);
    expect(missingBusinessDetails({ ...complete, legal_name: " " })).toEqual(["Legal business name"]);
  });
});

describe("ABN and ACN check digits", () => {
  it("accepts real numbers and rejects mistyped ones", () => {
    expect(isValidBusinessNumber("51 824 753 556")).toBe(true);
    expect(isValidBusinessNumber("51 824 753 557")).toBe(false);
    expect(isValidBusinessNumber("010 499 966")).toBe(true);
    expect(isValidBusinessNumber("010 499 967")).toBe(false);
    expect(isValidBusinessNumber("12345")).toBe(false);
  });
  it("blocks a mistyped ABN from being sent for checking", () => {
    const details = { legal_name: "Harbour Table Pty Ltd", business_number: "51 824 753 557", business_address: "12 King St, Melbourne VIC 3000", representative_name: "Jo Lee", representative_email: "jo@example.com" };
    expect(missingBusinessDetails(details)).toEqual(["A valid 11-digit ABN or 9-digit ACN"]);
  });
});

describe("phone provider signatures", () => {
  // Published example from Twilio's request-validation documentation.
  const token = "12345";
  const url = "https://mycompany.com/myapp.php?foo=1&bar=2";
  const params = { CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" };
  it("matches the documented signature", async () => {
    expect(await twilioSignature(token, url, params)).toBe("0/KCTR6DLpKmkAf8muzZqo1nDgQ=");
  });
  it("rejects altered requests, wrong tokens and missing signatures", async () => {
    const good = "0/KCTR6DLpKmkAf8muzZqo1nDgQ=";
    expect(await isValidTwilioSignature(token, good, [url], params)).toBe(true);
    expect(await isValidTwilioSignature(token, good, [url], { ...params, To: "+18005550000" })).toBe(false);
    expect(await isValidTwilioSignature("wrong", good, [url], params)).toBe(false);
    expect(await isValidTwilioSignature(token, null, [url], params)).toBe(false);
    expect(await isValidTwilioSignature("", good, [url], params)).toBe(false);
  });
});

describe("forwarding guidance", () => {
  it("only shows dial codes for mobile services", () => {
    expect(forwardingGuide("mobile", "unanswered", "+61391234567").steps.join(" ")).toContain("**61*0391234567#");
    expect(forwardingGuide("landline", "unanswered", "+61391234567").steps.join(" ")).not.toContain("*");
    expect(forwardingGuide("mobile", "all", "+61391234567").dialCode).toBe("**21*0391234567#");
    expect(forwardingGuide("hosted", "all", "+61391234567").dialCode).toBeNull();
  });
});

describe("phone greeting", () => {
  it("speaks the owner's greeting as written, with nothing added", () => {
    expect(phoneGreeting("Harbour Table", "Thanks for calling Harbour Table.")).toBe("Thanks for calling Harbour Table.");
    expect(phoneGreeting("Harbour Table", "  ")).toBe("Thanks for calling Harbour Table. How can I help you today?");
  });
});

describe("ready numbers", () => {
  it("lets a restaurant keeping its number take one without a business check", () => {
    expect(canUseReadyNumber("keep", true, false).ok).toBe(true);
    expect(canUseReadyNumber(null, true, false).ok).toBe(true);
  });
  it("lets guests call an already-active AI number directly without another business check", () => {
    expect(canUseReadyNumber("new", true, false).ok).toBe(true);
  });
  it("still refuses unaccepted cost terms and a second number for either call choice", () => {
    expect(canUseReadyNumber("keep", false, false).ok).toBe(false);
    expect(canUseReadyNumber("keep", true, true).ok).toBe(false);
    expect(canUseReadyNumber("new", false, false).ok).toBe(false);
    expect(canUseReadyNumber("new", true, true).ok).toBe(false);
  });
});

describe("connection test", () => {
  const address = "https://example.test/api/public/phone/voice";
  const healthy = { serviceReady: true, numberFound: true, answerAddress: address, expectedAddress: address, liveStatus: 403, callReceived: true } as const;
  const statuses = (input: Parameters<typeof connectionChecks>[0]) => connectionChecks(input).map((check) => check.status);

  it("passes every check when the number, the live app and a received call line up", () => {
    expect(statuses(healthy)).toEqual(["ok", "ok", "ok", "ok"]);
  });
  it("flags an unpublished app and a number pointed elsewhere", () => {
    expect(statuses({ ...healthy, liveStatus: 404, answerAddress: null })).toEqual(["ok", "problem", "problem", "ok"]);
  });
  it("does not claim calls arrive before one has been received", () => {
    expect(statuses({ ...healthy, callReceived: false })[3]).toBe("unknown");
  });
  it("reports unknown, not a problem, when the phone service can't be asked", () => {
    expect(statuses({ ...healthy, numberFound: null, liveStatus: null })).toEqual(["ok", "unknown", "unknown", "ok"]);
  });
});

describe("customer details taken by the receptionist", () => {
  const caller = "+61479134385";

  it("refuses a stand-in name such as unknown", () => {
    for (const name of ["unknown", "Unknown", "N/A", "not provided", "customer", "Guest", "-", ""]) {
      expect(resolveCustomerDetails({ name, phone: "0412 345 678", callerNumber: caller })).toMatchObject({ ok: false, error: expect.stringContaining("name") });
    }
    expect(isPlaceholderName("Jay")).toBe(false);
    expect(isPlaceholderName("John Pork")).toBe(false);
  });

  it("refuses a stand-in or incomplete number when the caller's number is hidden", () => {
    for (const phone of ["unknown", "047019587", "04684021 9", "anonymous", ""]) {
      expect(resolveCustomerDetails({ name: "Jay", phone, callerNumber: null })).toMatchObject({ ok: false, error: expect.stringContaining("phone number") });
    }
    expect(resolveCustomerDetails({ name: "Jay", phone: "unknown", callerNumber: "+266696687" }).ok).toBe(false);
  });

  it("uses the number the customer is ringing from when no complete number was given", () => {
    expect(resolveCustomerDetails({ name: "Jay", phone: "unknown", callerNumber: caller })).toEqual({ ok: true, name: "Jay", phone: caller, usedCallerNumber: true });
    expect(resolveCustomerDetails({ name: "Jay", phone: "047019587", callerNumber: caller })).toEqual({ ok: true, name: "Jay", phone: caller, usedCallerNumber: true });
  });

  it("keeps a different complete number the customer gave", () => {
    expect(resolveCustomerDetails({ name: "Jay", phone: "0434 610 714", callerNumber: caller })).toEqual({ ok: true, name: "Jay", phone: "0434 610 714", usedCallerNumber: false });
    expect(resolveCustomerDetails({ name: "Jay", phone: caller, callerNumber: caller })).toEqual({ ok: true, name: "Jay", phone: caller, usedCallerNumber: false });
  });

  it("lets a callback be saved without a name but never with a stand-in one", () => {
    expect(resolveCustomerDetails({ name: "unknown", phone: "0412345678", callerNumber: null, nameRequired: false })).toEqual({ ok: true, name: "", phone: "0412345678", usedCallerNumber: false });
  });

  it("says an Australian number back in local form", () => {
    expect(spokenPhoneNumber(caller)).toBe("0479 134 385");
  });
});
