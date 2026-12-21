import type { GhlChannel } from "./ghl-schemas";

export type GhlCurlActionSnippet = {
  id: string;
  name: string;
  placement: "custom_action" | "workflow_webhook";
  placementLabel: string;
  method: "GET" | "POST";
  description: string;
  requiredFieldsNote: string;
  curl: string;
};

/**
 * Generates copy-paste cURL commands formatted for GoHighLevel Voice AI / Conversation AI
 * "Import cURL" (using GHL's <AI_COLLECTED_STRING> and <AI_COLLECTED_NUMBER> placeholders).
 */
export function buildGhlCurlSnippets(options: {
  origin: string;
  apiKey?: string | null;
  channel?: GhlChannel;
}): GhlCurlActionSnippet[] {
  const origin = options.origin.replace(/\/+$/, "");
  const key = options.apiKey?.trim() || "YOUR_GHL_API_KEY";
  const channel: GhlChannel = options.channel ?? "phone";

  return [
    {
      id: "context",
      name: "1. get_restaurant_context",
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "GET",
      description:
        "Run at the start of a conversation or before answering questions about hours, rules, or seating.",
      requiredFieldsNote: "No body or parameters required.",
      curl: `curl -X GET '${origin}/api/public/ghl/context' \\
  -H 'Authorization: Bearer ${key}'`,
    },
    {
      id: "availability",
      name: "2. check_availability",
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "POST",
      description:
        'Check pickup/delivery timing (mode="order") or open table slots (mode="reservation") before promising a time.',
      requiredFieldsNote:
        "Keep 'mode' required; uncheck Required on order_type, requested_at, date, and party_size.",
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
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "POST",
      description:
        "Run ONLY after reading back all dishes, options, order type, name, and phone number and getting confirmation.",
      requiredFieldsNote:
        "Keep order_type, customer_name, customer_phone, and items required; uncheck Required on delivery/notes/requested_at fields.",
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
    "call_id": "{{call.id}}",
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
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "POST",
      description:
        "Run ONLY after checking open slots with check_availability and confirming date, time, party size, name, and phone.",
      requiredFieldsNote:
        "Keep customer_name, customer_phone, reservation_start, and party_size required; uncheck Required on customer_email, custom_answer, notes.",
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
    "call_id": "{{call.id}}",
    "caller_phone": "{{contact.phone}}",
    "channel": "${channel}"
  }'`,
    },
    {
      id: "callback",
      name: "5. request_callback",
      placement: "custom_action",
      placementLabel: "During-call Custom Action",
      method: "POST",
      description:
        "Run when caller requests staff/manager, catering help, or an allergen check staff must confirm.",
      requiredFieldsNote:
        "Keep customer_phone and reason required; uncheck Required on customer_name.",
      curl: `curl -X POST '${origin}/api/public/ghl/callback' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer ${key}' \\
  -d '{
    "customer_name": "<AI_COLLECTED_STRING>",
    "customer_phone": "<AI_COLLECTED_STRING>",
    "reason": "<AI_COLLECTED_STRING>",
    "call_id": "{{call.id}}",
    "caller_phone": "{{contact.phone}}",
    "channel": "${channel}"
  }'`,
    },
    {
      id: "call-log",
      name: "6. post_call_log",
      placement: "workflow_webhook",
      placementLabel: "After-call Workflow Webhook",
      method: "POST",
      description:
        "Add in GHL Automation -> Workflows (trigger: Voice AI Call Completed -> Webhook) to save transcripts in 3onShift.",
      requiredFieldsNote:
        "Do NOT add inside the during-call Custom Action popup; runs after call completion.",
      curl: `curl -X POST '${origin}/api/public/ghl/call-log' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer ${key}' \\
  -d '{
    "call_id": "{{call.id}}",
    "customer_phone": "{{contact.phone}}",
    "transcript": "{{voice_ai.transcript}}",
    "summary": "{{voice_ai.summary}}",
    "outcome": "completed",
    "usage_seconds": 120
  }'`,
    },
  ];
}
