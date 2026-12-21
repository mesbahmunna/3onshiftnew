import { describe, expect, it } from "vitest";
import {
  extractChatMessages,
  extractVoiceAiLogDetails,
  fetchGhlChatThreadTranscript,
  fetchGhlRecordingAudio,
  formatGhlChatMessagesTranscript,
  matchRecentVoiceCallLog,
} from "./ghl-api.server";

describe("ghl-api.server helpers", () => {
  it("extracts Voice AI call log fields and matches nearest call by phone tail", () => {
    const rawLogs = [
      {
        id: "call_older",
        fromNumber: "+61412345678",
        createdAt: "2026-12-21T08:00:00.000Z",
        duration: 45,
        summary: "Earlier call",
        transcript: "Hello",
        messageId: "msg_older",
      },
      {
        id: "call_target",
        fromNumber: "0412345678",
        createdAt: "2026-12-21T09:05:00.000Z",
        duration: 130,
        summary: "Ordered 1 Cheese Pasta",
        transcript: "bot: Hi!\nhuman: 1 Cheese Pasta please.",
        messageId: "msg_target",
      },
    ];

    expect(extractVoiceAiLogDetails(rawLogs[1])).toMatchObject({
      id: "call_target",
      messageId: "msg_target",
      durationSeconds: 130,
    });

    const matched = matchRecentVoiceCallLog(rawLogs, {
      customerPhone: "+61412345678",
      startedAt: "2026-12-21T09:03:00.000Z",
    });
    expect(matched?.id).toBe("call_target");
    expect(matched?.messageId).toBe("msg_target");
  });

  it("extracts and formats Conversation AI chat messages chronologically", () => {
    const payload = {
      messages: {
        messages: [
          {
            id: "m3",
            body: "Confirmed! Your payment link is below.",
            direction: "outbound",
            messageType: "TYPE_LIVE_CHAT",
            dateAdded: "2026-12-21T10:02:00.000Z",
          },
          {
            id: "m2",
            body: "Yes, pickup ASAP.",
            direction: "inbound",
            messageType: "TYPE_LIVE_CHAT",
            dateAdded: "2026-12-21T10:01:00.000Z",
          },
          {
            id: "m1",
            body: "",
            direction: "inbound",
            messageType: "TYPE_CALL",
            dateAdded: "2026-12-21T10:00:00.000Z",
          },
        ],
      },
    };

    const messages = extractChatMessages(payload);
    expect(messages).toHaveLength(2);
    const formatted = formatGhlChatMessagesTranscript(messages, {
      startedAt: "2026-12-21T10:01:30.000Z",
    });
    expect(formatted.transcript).toBe(
      "Visitor: Yes, pickup ASAP.\nAssistant: Confirmed! Your payment link is below.",
    );
    expect(formatted.summary).toContain("Web chat (2 messages)");
  });

  it("fetches binary recording audio and chat threads via mocked GHL endpoints", async () => {
    const fakeAudio = new Uint8Array([82, 73, 70, 70]);
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/recording")) {
        return new Response(fakeAudio, {
          status: 200,
          headers: { "content-type": "audio/x-wav; charset=binary" },
        });
      }
      if (url.includes("/conversations/search")) {
        return Response.json({ conversations: [{ id: "conv_1" }] });
      }
      if (url.includes("/conversations/conv_1/messages")) {
        return Response.json({
          messages: {
            messages: [
              {
                id: "1",
                body: "Hi, table for 2",
                direction: "inbound",
                messageType: "TYPE_LIVE_CHAT",
                dateAdded: "2026-12-21T10:00:00.000Z",
              },
            ],
          },
        });
      }
      return new Response("Not found", { status: 404 });
    };

    const audio = await fetchGhlRecordingAudio({
      locationId: "loc_1",
      messageId: "msg_1",
      token: "pit_123",
      fetchImpl: mockFetch,
    });
    expect(audio.contentType).toBe("audio/x-wav");
    expect(audio.buffer.byteLength).toBe(4);

    const chat = await fetchGhlChatThreadTranscript({
      locationId: "loc_1",
      token: "pit_123",
      contactId: "contact_1",
      fetchImpl: mockFetch,
    });
    expect(chat?.conversationId).toBe("conv_1");
    expect(chat?.transcript).toBe("Visitor: Hi, table for 2");
  });

  it("paginates full chat history across multiple GHL pages and prefers Live Chat conversations", async () => {
    const requestedUrls: string[] = [];
    const page1Messages = Array.from({ length: 25 }, (_, i) => ({
      id: `p1_${i}`,
      body: `Later message ${i}`,
      direction: i % 2 === 0 ? "inbound" : "outbound",
      messageType: "TYPE_LIVE_CHAT",
      dateAdded: new Date(Date.UTC(2026, 11, 21, 10, 30, i)).toISOString(),
    }));
    const page2Messages = Array.from({ length: 25 }, (_, i) => ({
      id: `p2_${i}`,
      body: `Earlier message ${i}`,
      direction: i % 2 === 0 ? "inbound" : "outbound",
      messageType: "TYPE_LIVE_CHAT",
      dateAdded: new Date(Date.UTC(2026, 11, 21, 10, 0, i)).toISOString(),
    }));

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes("/conversations/search")) {
        return Response.json({
          conversations: [
            { id: "conv_sms", type: "TYPE_PHONE" },
            { id: "conv_chat", type: "TYPE_LIVE_CHAT" },
          ],
        });
      }
      if (
        url.includes("/conversations/conv_chat/messages") &&
        url.includes("lastMessageId=p1_24")
      ) {
        return Response.json({
          messages: { messages: page2Messages, nextPage: false, lastMessageId: "p2_24" },
        });
      }
      if (url.includes("/conversations/conv_chat/messages")) {
        return Response.json({
          messages: { messages: page1Messages, nextPage: true, lastMessageId: "p1_24" },
        });
      }
      return new Response("Not found", { status: 404 });
    };

    const chat = await fetchGhlChatThreadTranscript({
      locationId: "loc_1",
      token: "pit-secret",
      customerPhone: "0412345678",
      startedAt: "2026-12-21T10:30:00.000Z",
      fetchImpl: mockFetch,
    });

    expect(chat?.conversationId).toBe("conv_chat");
    expect(chat?.messageCount).toBe(50);
    expect(chat?.transcript).toContain("Visitor: Earlier message 0");
    expect(chat?.transcript).toContain("Visitor: Later message 24");
    expect(requestedUrls.some((u) => u.includes("limit=100"))).toBe(true);
  });
});
