import type { GhlChannel } from "./ghl-schemas";

export type GhlCurlParameterSpec = {
  name: string;
  required: boolean;
  description: string;
};

export type GhlCurlActionSnippet = {
  id: string;
  name: string;
  actionName: string;
  placement: "custom_action" | "workflow_webhook";
  placementLabel: string;
  method: "GET" | "POST";
  description: string;
  triggerCondition: string;
  waitMessage: string;
  retryOnFailure: boolean;
  timeoutSeconds: number;
  requiredFieldsNote: string;
  parameters: GhlCurlParameterSpec[];
  sampleJson: string | null;
  curl: string;
};

export function pickSampleGhlDish(
  items: ReadonlyArray<{ id: string; name: string }>,
  groups: ReadonlyArray<{
    id: string;
    menu_item_id: string;
    required: boolean;
    minimum_choices: number;
  }>,
  options: ReadonlyArray<{ option_group_id: string; name: string; available: boolean }>,
): { dishName: string; optionNames: string } {
  if (items.length === 0) return { dishName: "", optionNames: "" };

  const requiredFor = (itemId: string) =>
    groups.filter((g) => g.menu_item_id === itemId && (g.required || g.minimum_choices > 0));

  const withoutRequired = items.find((item) => requiredFor(item.id).length === 0);
  if (withoutRequired) {
    return { dishName: withoutRequired.name, optionNames: "" };
  }

  const fallback = items[0]!;
  const chosen: string[] = [];
  for (const group of requiredFor(fallback.id)) {
    const countNeeded = Math.max(1, group.minimum_choices || 1);
    const matching = options.filter((o) => o.option_group_id === group.id && o.available);
    for (const opt of matching.slice(0, countNeeded)) {
      chosen.push(opt.name);
    }
  }
  return { dishName: fallback.name, optionNames: chosen.join(", ") };
}

/**
 * Generates copy-paste cURL commands, GHL General tab settings, AI parameter descriptions,
 * and Sample Request JSON bodies for GoHighLevel Voice AI / Conversation AI "Import cURL".
 */
export function buildGhlCurlSnippets(options: {
  origin: string;
  apiKey?: string | null;
  channel?: GhlChannel;
  sampleDishName?: string | null;
  sampleOptionNames?: string | null;
}): GhlCurlActionSnippet[] {
  const origin = options.origin.replace(/\/+$/, "");
  const key = options.apiKey?.trim() || "YOUR_GHL_API_KEY";
  const channel: GhlChannel = options.channel ?? "phone";
  const callIdTemplate = channel === "web_chat" ? "{{contact.id}}" : "{{call.id}}";
  const sampleDish = options.sampleDishName?.trim() || "Exact Dish Name";
  const sampleOptions = options.sampleOptionNames?.trim() || "";

  return [
    {
      id: "context",
      name: "1. get_restaurant_context",
      actionName: "get_restaurant_context",
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "GET",
      description:
        "Run at the start of a conversation or before answering questions about hours, rules, or seating.",
      triggerCondition:
        "Trigger this at the start of the call or whenever the caller asks about opening hours, pickup or delivery availability, menu items, or seating areas.",
      waitMessage: "Let me quickly check the restaurant's live details for you.",
      retryOnFailure: true,
      timeoutSeconds: 10,
      requiredFieldsNote: "No body or AI parameters required.",
      parameters: [],
      sampleJson: null,
      curl: `curl -X GET '${origin}/api/public/ghl/context' \\
  -H 'Authorization: Bearer ${key}'`,
    },
    {
      id: "availability",
      name: "2. check_availability",
      actionName: "check_availability",
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "POST",
      description:
        'Check pickup/delivery timing (mode="order") or open table slots (mode="reservation") before promising a time.',
      triggerCondition:
        'Trigger this before promising an order pickup or delivery time, or before booking a table, to check live opening hours (mode="order") or open reservation slots (mode="reservation").',
      waitMessage: "One moment while I check availability for that time.",
      retryOnFailure: true,
      timeoutSeconds: 10,
      requiredFieldsNote:
        "Keep 'mode' required; uncheck Required on order_type, requested_at, date, and party_size.",
      parameters: [
        {
          name: "mode",
          required: true,
          description:
            'Pass "order" to check pickup or delivery timing, or "reservation" to check table booking slots.',
        },
        {
          name: "order_type",
          required: false,
          description:
            'For orders only: pass "pickup" or "delivery". Leave empty when mode is "reservation".',
        },
        {
          name: "requested_at",
          required: false,
          description:
            'For orders only: requested pickup or delivery time in ISO-8601 format with offset, or "ASAP".',
        },
        {
          name: "date",
          required: false,
          description: "For reservations only: requested booking date in YYYY-MM-DD format.",
        },
        {
          name: "party_size",
          required: false,
          description: "For reservations only: number of guests as an integer (1 to 100).",
        },
      ],
      sampleJson: JSON.stringify(
        {
          mode: "order",
          order_type: "pickup",
          requested_at: "ASAP",
          date: "",
          party_size: 0,
        },
        null,
        2,
      ),
      curl: `curl -X POST '${origin}/api/public/ghl/availability' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer ${key}' \\
  -d '{
    "mode": "<AI_COLLECTED_STRING>",
    "order_type": "<AI_COLLECTED_STRING>",
    "requested_at": "<AI_COLLECTED_STRING>",
    "date": "<AI_COLLECTED_STRING>",
    "party_size": <AI_COLLECTED_NUMBER>
  }'`,
    },
    {
      id: "order",
      name: "3. create_order",
      actionName: "create_order",
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "POST",
      description:
        "Run ONLY after reading back all dishes, options, order type, name, and phone number and getting confirmation.",
      triggerCondition:
        "Trigger this ONLY after reading back all dishes, options, quantities, pickup/delivery details, customer name, and phone number and receiving explicit confirmation from the caller.",
      waitMessage: "Please hold for a moment while I send your order through to the kitchen.",
      retryOnFailure: false,
      timeoutSeconds: 15,
      requiredFieldsNote:
        "Keep key names intact (do NOT replace key 'option_names' with its description). Uncheck Required on delivery/notes/requested_at fields.",
      parameters: [
        {
          name: "order_type",
          required: true,
          description: 'Order type: either "pickup" or "delivery".',
        },
        {
          name: "customer_name",
          required: true,
          description: "Customer full name for the order.",
        },
        {
          name: "customer_phone",
          required: true,
          description: "Customer phone or mobile number.",
        },
        {
          name: "requested_at",
          required: false,
          description: 'Requested time in ISO-8601 format with offset, or "ASAP".',
        },
        {
          name: "delivery_address",
          required: false,
          description:
            "Delivery street address (for delivery orders only; leave empty for pickup).",
        },
        {
          name: "delivery_suburb",
          required: false,
          description: "Delivery suburb name (for delivery orders only; leave empty for pickup).",
        },
        {
          name: "delivery_postcode",
          required: false,
          description:
            "4-digit Australian delivery postcode (for delivery orders only; leave empty for pickup).",
        },
        {
          name: "notes",
          required: false,
          description: "Overall order notes or allergy notes, or leave empty.",
        },
        {
          name: "items[].item_name",
          required: true,
          description: "Exact dish name from the restaurant menu.",
        },
        {
          name: "items[].quantity",
          required: true,
          description: "Quantity of this dish ordered (integer 1 or more).",
        },
        {
          name: "items[].option_names",
          required: false,
          description:
            'Chosen sizes, flavours, or extras separated by commas (for example "Large, Extra Cheese"), or leave empty.',
        },
        {
          name: "items[].notes",
          required: false,
          description: "Preparation notes for this specific dish, or leave empty.",
        },
      ],
      sampleJson: JSON.stringify(
        {
          order_type: "pickup",
          customer_name: "Test Customer",
          customer_phone: "0412345678",
          requested_at: "ASAP",
          delivery_address: "",
          delivery_suburb: "",
          delivery_postcode: "",
          notes: "",
          items: [
            {
              item_name: sampleDish,
              quantity: 1,
              option_names: sampleOptions,
              notes: "",
            },
          ],
          call_id: "",
          caller_phone: "",
          channel,
        },
        null,
        2,
      ),
      curl: `curl -X POST '${origin}/api/public/ghl/order' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer ${key}' \\
  -d '{
    "order_type": "<AI_COLLECTED_STRING>",
    "customer_name": "<AI_COLLECTED_STRING>",
    "customer_phone": "<AI_COLLECTED_STRING>",
    "requested_at": "<AI_COLLECTED_STRING>",
    "delivery_address": "<AI_COLLECTED_STRING>",
    "delivery_suburb": "<AI_COLLECTED_STRING>",
    "delivery_postcode": "<AI_COLLECTED_STRING>",
    "notes": "<AI_COLLECTED_STRING>",
    "call_id": "${callIdTemplate}",
    "caller_phone": "{{contact.phone}}",
    "channel": "${channel}",
    "items": [
      {
        "item_name": "<AI_COLLECTED_STRING>",
        "quantity": <AI_COLLECTED_NUMBER>,
        "option_names": "<AI_COLLECTED_STRING>",
        "notes": "<AI_COLLECTED_STRING>"
      }
    ]
  }'`,
    },
    {
      id: "reservation",
      name: "4. create_reservation",
      actionName: "create_reservation",
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "POST",
      description:
        "Run ONLY after checking open slots with check_availability and confirming date, time, party size, name, and phone.",
      triggerCondition:
        "Trigger this ONLY after checking open slots with check_availability and confirming the exact date, time, party size, guest name, and phone number with the caller.",
      waitMessage: "One moment while I lock in your table booking.",
      retryOnFailure: false,
      timeoutSeconds: 15,
      requiredFieldsNote:
        "Keep customer_name, customer_phone, reservation_start, and party_size required; uncheck Required on customer_email, custom_answer, notes.",
      parameters: [
        {
          name: "customer_name",
          required: true,
          description: "Guest full name for the table booking.",
        },
        {
          name: "customer_phone",
          required: true,
          description: "Guest phone or mobile number.",
        },
        {
          name: "reservation_start",
          required: true,
          description:
            "Booking start date and time from check_availability in ISO-8601 format with timezone offset (e.g. 2026-12-24T19:00:00+11:00).",
        },
        {
          name: "party_size",
          required: true,
          description: "Number of guests for the reservation (integer 1 to 100).",
        },
        {
          name: "customer_email",
          required: false,
          description: "Guest email address if provided or required, otherwise leave empty.",
        },
        {
          name: "custom_answer",
          required: false,
          description:
            "Guest answer to the restaurant's reservation question if asked, otherwise leave empty.",
        },
        {
          name: "notes",
          required: false,
          description:
            "Any special requests or dietary notes for the booking, otherwise leave empty.",
        },
      ],
      sampleJson: JSON.stringify(
        {
          customer_name: "Test Guest",
          customer_phone: "0412345678",
          reservation_start: "2026-12-24T19:00:00+11:00",
          party_size: 2,
          customer_email: "",
          custom_answer: "",
          notes: "",
          call_id: "",
          caller_phone: "",
          channel,
        },
        null,
        2,
      ),
      curl: `curl -X POST '${origin}/api/public/ghl/reservation' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer ${key}' \\
  -d '{
    "customer_name": "<AI_COLLECTED_STRING>",
    "customer_phone": "<AI_COLLECTED_STRING>",
    "reservation_start": "<AI_COLLECTED_STRING>",
    "party_size": <AI_COLLECTED_NUMBER>,
    "customer_email": "<AI_COLLECTED_STRING>",
    "custom_answer": "<AI_COLLECTED_STRING>",
    "notes": "<AI_COLLECTED_STRING>",
    "call_id": "${callIdTemplate}",
    "caller_phone": "{{contact.phone}}",
    "channel": "${channel}"
  }'`,
    },
    {
      id: "callback",
      name: "5. request_callback",
      actionName: "request_callback",
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "POST",
      description:
        "Run when caller requests staff/manager, catering help, or an allergen check staff must confirm.",
      triggerCondition:
        "Trigger this when the caller asks to speak with staff or a manager, asks an allergen or dietary safety question you cannot guarantee, or has a catering or special inquiry.",
      waitMessage: "One second while I pass a callback note to the restaurant team.",
      retryOnFailure: false,
      timeoutSeconds: 10,
      requiredFieldsNote:
        "Keep customer_phone and reason required; uncheck Required on customer_name.",
      parameters: [
        {
          name: "customer_name",
          required: false,
          description: "Caller's name if provided, otherwise leave empty.",
        },
        {
          name: "customer_phone",
          required: true,
          description: "Caller's phone or mobile number for staff to return the call.",
        },
        {
          name: "reason",
          required: true,
          description: "Short summary of why the caller wants a callback from staff.",
        },
      ],
      sampleJson: JSON.stringify(
        {
          customer_name: "Test Caller",
          customer_phone: "0412345678",
          reason: "Allergen check request",
          call_id: "",
          caller_phone: "",
          channel,
        },
        null,
        2,
      ),
      curl: `curl -X POST '${origin}/api/public/ghl/callback' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer ${key}' \\
  -d '{
    "customer_name": "<AI_COLLECTED_STRING>",
    "customer_phone": "<AI_COLLECTED_STRING>",
    "reason": "<AI_COLLECTED_STRING>",
    "call_id": "${callIdTemplate}",
    "caller_phone": "{{contact.phone}}",
    "channel": "${channel}"
  }'`,
    },
    channel === "web_chat"
      ? {
          id: "call-log",
          name: "6. post_chat_log",
          actionName: "post_chat_log",
          placement: "workflow_webhook",
          placementLabel: "After-chat Workflow Webhook",
          method: "POST",
          description:
            "Add in GHL Automation -> Workflows (Conversation AI / Contact Replied -> Webhook) to save chat transcripts on orders in 3onShift.",
          triggerCondition:
            "Triggered automatically when a Conversation AI web chat finishes via GHL Workflow.",
          waitMessage: "Not used (runs after the chat ends).",
          retryOnFailure: true,
          timeoutSeconds: 10,
          requiredFieldsNote:
            "Do NOT add inside Conversation AI API Call actions; runs from a GHL Workflow Webhook.",
          parameters: [],
          sampleJson: JSON.stringify(
            {
              call_id: "sample_contact_123",
              customer_phone: "0412345678",
              transcript: "Visitor: Hi, 1 Cheese Pasta for pickup.\nAssistant: Confirmed!",
              summary: "Customer ordered 1 Cheese Pasta for pickup.",
              outcome: "completed",
              channel: "web_chat",
            },
            null,
            2,
          ),
          curl: `curl -X POST '${origin}/api/public/ghl/call-log' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer ${key}' \\
  -d '{
    "call_id": "{{contact.id}}",
    "customer_phone": "{{contact.phone}}",
    "transcript": "{{message.body}}",
    "summary": "{{conversation.summary}}",
    "outcome": "completed",
    "channel": "web_chat"
  }'`,
        }
      : {
          id: "call-log",
          name: "6. post_call_log",
          actionName: "post_call_log",
          placement: "workflow_webhook",
          placementLabel: "After-call Workflow Webhook",
          method: "POST",
          description:
            "Add in GHL Automation -> Workflows (trigger: Voice AI Call Completed / Transcript Generated -> Webhook) to save transcripts & call recordings in 3onShift.",
          triggerCondition:
            "Triggered automatically after a Voice AI call finishes via GHL Workflow.",
          waitMessage: "Not used (runs after the call ends).",
          retryOnFailure: true,
          timeoutSeconds: 10,
          requiredFieldsNote:
            "Do NOT add inside the during-call Custom Action popup; map recording_url from GHL's Call/Voice custom value.",
          parameters: [],
          sampleJson: JSON.stringify(
            {
              call_id: "sample_call_123",
              customer_phone: "0412345678",
              transcript: "Sample call transcript",
              summary: "Caller inquired about pickup order.",
              recording_url: "https://example.com/recordings/sample-call.mp3",
              outcome: "completed",
              usage_seconds: 120,
              channel,
            },
            null,
            2,
          ),
          curl: `curl -X POST '${origin}/api/public/ghl/call-log' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer ${key}' \\
  -d '{
    "call_id": "{{call.id}}",
    "customer_phone": "{{contact.phone}}",
    "transcript": "{{voice_ai.transcript}}",
    "summary": "{{voice_ai.summary}}",
    "recording_url": "{{voice_ai.recording_url}}",
    "outcome": "completed",
    "usage_seconds": 120,
    "channel": "${channel}"
  }'`,
        },
  ];
}

/**
 * Builds a complete GoHighLevel Voice AI / Conversation AI system prompt by combining
 * 3onShift's channel-specific booking/order tool rules with the restaurant's own menu & tone notes.
 */
export function buildGhlAgentSystemPrompt(options: {
  restaurantName?: string | null;
  receptionistName?: string | null;
  channel?: GhlChannel;
  agentPrompt?: string | null;
}): string {
  const restaurant = options.restaurantName?.trim() || "the restaurant";
  const assistant = options.receptionistName?.trim() || "Ella";
  const channel: GhlChannel = options.channel ?? "phone";
  const notes = options.agentPrompt?.trim();

  const channelGuidance =
    channel === "web_chat"
      ? [
          `CHANNEL STYLE (WEB CHAT):`,
          `- Keep replies concise, friendly, and easy to scan in a chat bubble (short paragraphs or bullet points).`,
          `- When an action returns \`payment_url\` or \`manage_url\`, copy the exact URL character-for-character into your reply or button—never shorten, regenerate, or guess any characters in the token. If no URL is returned, do not invent one.`,
        ].join("\n")
      : [
          `CHANNEL STYLE (${channel === "web_call" ? "WEB VOICE CALL" : "PHONE VOICE CALL"}):`,
          `- Speak warmly and naturally in short sentences, one question at a time, using Australian English.`,
          `- Never read URLs character by character aloud; let the caller know their payment or booking link is being sent by SMS.`,
        ].join("\n");

  const sections = [
    `You are ${assistant}, the AI receptionist for ${restaurant}.`,
    channelGuidance,
    `CORE ORDERING, BOOKING & SAFETY RULES:
1. Never invent dishes, prices, sizes, opening hours, delivery rules, or seating areas. Use your Knowledge Base and call \`get_restaurant_context\` at the start of the conversation or whenever live hours or rules are needed.
2. Always call \`check_availability\` before promising a pickup/delivery time (\`mode: "order"\`) or confirming a table booking time (\`mode: "reservation"\`).
3. Before calling \`create_order\`:
   - Collect order type (\`pickup\` or \`delivery\`), exact dish names, quantities, any required flavours/sizes/extras, customer name, phone number (and street address, suburb, and 4-digit postcode if delivery).
   - Read back the full order summary (every dish, option, quantity, order type, and phone number) and wait for explicit confirmation before calling \`create_order\`.
   - Always include \`"channel": "${channel}"\` in tool payloads.
   - Never tell a customer to pay in store if an online payment link is returned or required; follow the returned payment instructions.
4. Before calling \`create_reservation\`:
   - Check open slots first with \`check_availability\` (\`mode: "reservation"\`).
   - Confirm date, time, party size, guest name, and phone number, then call \`create_reservation\` with \`"channel": "${channel}"\`.
5. For serious food allergies, dietary safety guarantees, catering inquiries, closed-hour or payment-link issues, or requests to speak with the owner, manager, or staff, do not guess—collect the customer's name, phone number, and clear reason and call \`request_callback\` with \`"channel": "${channel}"\`.`,
  ];

  if (notes) {
    sections.push(`RESTAURANT TRAINING & MENU NOTES:\n${notes}`);
  }

  return sections.join("\n\n");
}
