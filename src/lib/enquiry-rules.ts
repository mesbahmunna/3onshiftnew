export type EnquiryBucket = "unsolved" | "solved";
export type EnquiryChannelKey = "phone" | "web_chat" | "web_call";
export type EnquiryType =
  "callback" | "owner_request" | "hours_or_info" | "food_availability" | "general";

export function enquiryBucket(status: string): EnquiryBucket {
  return status === "closed" ? "solved" : "unsolved";
}

export function enquiryStatusLabel(bucket: EnquiryBucket): "Solved" | "Unsolved" {
  return bucket === "solved" ? "Solved" : "Unsolved";
}

export function inferEnquiryType(reason: string): EnquiryType {
  const text = reason.trim();
  if (
    /\b(owner|manager|supervisor|speak\s+(?:to|with)|talk\s+(?:to|with)|transfer\s+(?:me|to))\b/i.test(
      text,
    )
  ) {
    return "owner_request";
  }
  if (
    /\b(opening\s*hours?|open\s+today|closing\s*time|close\s+at|public\s+holiday|what\s+time\s+do\s+you|when\s+do\s+you\s+open|hours?)\b/i.test(
      text,
    )
  ) {
    return "hours_or_info";
  }
  if (
    /\b(availab|out\s+of\s+stock|sold\s+out|allerg|gluten|vegan|vegetarian|halal|dairy|nut|menu\s+item|food)\b/i.test(
      text,
    )
  ) {
    return "food_availability";
  }
  if (
    /\b(call\s*back|callback|ring\s*back|contact\s+urgently|payment|stripe|refund|complaint|issue|problem)\b/i.test(
      text,
    )
  ) {
    return "callback";
  }
  return "general";
}

const ENQUIRY_TYPE_LABELS: Record<EnquiryType, string> = {
  callback: "Callback request",
  owner_request: "Talk to owner",
  hours_or_info: "Opening hours & info",
  food_availability: "Food & availability",
  general: "General enquiry",
};

export function enquiryTypeLabel(type: string | null | undefined, reason = ""): string {
  if (type && type in ENQUIRY_TYPE_LABELS && type !== "callback") {
    return ENQUIRY_TYPE_LABELS[type as EnquiryType];
  }
  const inferred = inferEnquiryType(reason);
  if (type === "callback" && inferred === "general") return ENQUIRY_TYPE_LABELS.callback;
  return ENQUIRY_TYPE_LABELS[inferred];
}

export function enquiryChannelKey(
  call: { purpose?: string | null; access_source?: string | null } | null | undefined,
): EnquiryChannelKey {
  if (call?.purpose === "ghl_web_chat" || call?.purpose === "website_chat") return "web_chat";
  if (call?.purpose === "ghl_web_call" || call?.purpose === "website_widget") return "web_call";
  return "phone";
}

export function enquiryChannelLabel(channel: EnquiryChannelKey): string {
  if (channel === "web_chat") return "Web Chat";
  if (channel === "web_call") return "Web Call";
  return "Phone call";
}

export function summarizeEnquiries<T extends { status: string; channelKey: EnquiryChannelKey }>(
  rows: readonly T[],
) {
  let unsolved = 0;
  let solved = 0;
  let phoneCount = 0;
  let webChatCount = 0;
  let webCallCount = 0;

  for (const row of rows) {
    if (enquiryBucket(row.status) === "solved") solved += 1;
    else unsolved += 1;
    if (row.channelKey === "web_chat") webChatCount += 1;
    else if (row.channelKey === "web_call") webCallCount += 1;
    else phoneCount += 1;
  }

  return {
    total: rows.length,
    unsolved,
    solved,
    phoneCount,
    webChatCount,
    webCallCount,
  };
}

export function filterEnquiries<
  T extends {
    status: string;
    channelKey: EnquiryChannelKey;
    customer_name: string;
    customer_phone: string;
    reason: string;
    resolution_note?: string | null;
    summary?: string | null;
  },
>(
  rows: readonly T[],
  filters: {
    bucket: "all" | EnquiryBucket;
    channel: "all" | EnquiryChannelKey;
    search: string;
  },
): T[] {
  const q = filters.search.trim().toLowerCase();
  return rows.filter((row) => {
    if (filters.bucket !== "all" && enquiryBucket(row.status) !== filters.bucket) return false;
    if (filters.channel !== "all" && row.channelKey !== filters.channel) return false;
    if (!q) return true;
    const haystack = [
      row.customer_name,
      row.customer_phone,
      row.reason,
      row.resolution_note ?? "",
      row.summary ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function extractAutoEnquiryReason(input: {
  summary?: string | null;
  transcript?: string | null;
}): string {
  const summary = input.summary?.trim() ?? "";
  if (summary && !/^Web chat \(\d+ messages\)\s*[—-]?$/i.test(summary)) {
    return summary.slice(0, 400);
  }
  const transcript = input.transcript?.trim() ?? "";
  if (!transcript) return "";
  const lines = transcript
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const visitorLine =
    lines.find((line) => /^(Visitor|Caller|Customer|User):/i.test(line)) ?? lines[0] ?? "";
  return visitorLine.slice(0, 400);
}
