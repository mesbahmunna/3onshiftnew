import { describe, expect, it } from "vitest";
import {
  enquiryBucket,
  enquiryChannelKey,
  enquiryChannelLabel,
  enquiryStatusLabel,
  enquiryTypeLabel,
  extractAutoEnquiryReason,
  filterEnquiries,
  inferEnquiryType,
  summarizeEnquiries,
} from "./enquiry-rules";

describe("enquiry-rules", () => {
  it("maps database callback statuses into Unsolved and Solved buckets", () => {
    expect(enquiryBucket("new")).toBe("unsolved");
    expect(enquiryBucket("contacted")).toBe("unsolved");
    expect(enquiryBucket("closed")).toBe("solved");
    expect(enquiryStatusLabel("unsolved")).toBe("Unsolved");
    expect(enquiryStatusLabel("solved")).toBe("Solved");
  });

  it("infers enquiry types from common call and chat reasons", () => {
    expect(inferEnquiryType("Customer wants to speak with the owner urgently")).toBe(
      "owner_request",
    );
    expect(inferEnquiryType("Asked what opening hours apply on Sunday")).toBe("hours_or_info");
    expect(inferEnquiryType("Asked if gluten free pizza base is available")).toBe(
      "food_availability",
    );
    expect(inferEnquiryType("Payment link failed, wants a callback")).toBe("callback");
    expect(enquiryTypeLabel("callback", "Wants to talk to owner")).toBe("Talk to owner");
    expect(enquiryTypeLabel("callback", "Please ring back later")).toBe("Callback request");
  });

  it("maps call metadata to channel keys and labels", () => {
    expect(enquiryChannelKey({ purpose: "ghl_web_chat" })).toBe("web_chat");
    expect(enquiryChannelKey({ purpose: "ghl_web_call" })).toBe("web_call");
    expect(enquiryChannelKey({ purpose: "ghl_voice" })).toBe("phone");
    expect(enquiryChannelLabel("web_chat")).toBe("Web Chat");
    expect(enquiryChannelLabel("phone")).toBe("Phone call");
  });

  it("summarizes and filters enquiries by status, channel, and search query", () => {
    const rows = [
      {
        id: "1",
        status: "new",
        channelKey: "web_chat" as const,
        customer_name: "Kapil",
        customer_phone: "0434610714",
        reason: "Talk to owner about payment",
        resolution_note: "",
        summary: "",
      },
      {
        id: "2",
        status: "closed",
        channelKey: "phone" as const,
        customer_name: "Mia",
        customer_phone: "0412000111",
        reason: "Asked opening hours for Friday",
        resolution_note: "Confirmed 5pm-10pm",
        summary: "",
      },
    ];

    expect(summarizeEnquiries(rows)).toEqual({
      total: 2,
      unsolved: 1,
      solved: 1,
      phoneCount: 1,
      webChatCount: 1,
      webCallCount: 0,
    });

    expect(
      filterEnquiries(rows, { bucket: "unsolved", channel: "all", search: "" }).map((r) => r.id),
    ).toEqual(["1"]);
    expect(
      filterEnquiries(rows, { bucket: "solved", channel: "phone", search: "friday" }).map(
        (r) => r.id,
      ),
    ).toEqual(["2"]);
  });

  it("extracts a clean enquiry reason from summary or first visitor transcript line", () => {
    expect(extractAutoEnquiryReason({ summary: "Asked about vegan pizza options" })).toBe(
      "Asked about vegan pizza options",
    );
    expect(
      extractAutoEnquiryReason({
        summary: "",
        transcript: "Assistant: Hi!\nVisitor: Are you open past 9pm tonight?",
      }),
    ).toBe("Visitor: Are you open past 9pm tonight?");
  });
});
