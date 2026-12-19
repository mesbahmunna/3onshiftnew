type OrderCall = {
  direction: string;
  access_source: string;
  purpose: string | null;
};

/** Use saved channel metadata, never a customer's number, to label the order. */
export function orderSourceLabel(source: string, call: OrderCall | null): string {
  if (source === "test" || call?.direction === "test") return "Test order";
  if (call?.purpose === "ghl_voice") return "GHL Voice";
  if (call?.purpose === "ghl_web_call") return "GHL Web call";
  if (call?.purpose === "ghl_web_chat") return "GHL Web chat";
  if (call?.access_source === "phone") return "Phone";
  if (call?.purpose === "website_chat") return "Chat";
  if (call?.purpose === "website_widget") return "Web call";
  if (source === "manual") return "Manual order";
  return "AI order — source unavailable";
}