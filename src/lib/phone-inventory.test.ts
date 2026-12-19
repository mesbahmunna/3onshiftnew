import { describe, expect, it } from "vitest";
import { availableInventoryNumbers } from "./phone-inventory";

describe("automatic Twilio inventory", () => {
  const first = { sid: "PNfirst", phone_number: "+61485039096", status: "in-use", capabilities: { voice: true } };
  const second = { ...first, sid: "PNsecond", phone_number: "+61468186151" };
  it("shows active Australian numbers without a manually added pool row", () => {
    expect(availableInventoryNumbers([first, second], []).map((row) => row.phone_number)).toEqual(["+61485039096", "+61468186151"]);
  });
  it("excludes numbers assigned by number or provider reference", () => {
    expect(availableInventoryNumbers([first, second], [{ phone_number: first.phone_number, phone_number_sid: null }])).toEqual([second]);
    expect(availableInventoryNumbers([first, second], [{ phone_number: null, phone_number_sid: second.sid }])).toEqual([first]);
  });
  it("excludes non-Australian, inactive and non-voice numbers", () => {
    expect(availableInventoryNumbers([
      { ...first, phone_number: "+18159164810" },
      { ...first, status: "released" },
      { ...first, capabilities: { voice: false } },
    ], [])).toEqual([]);
  });
});