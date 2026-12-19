// Short codes for menu IDs in the text the AI re-reads on every reply. A full ID is 36 characters; a code is the
// shortest start of it (at least 6 characters) that no other ID on the same menu shares. Full IDs are still accepted.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_LENGTH = 6;
const compact = (id: string) => id.replace(/-/g, "").toLowerCase();

export const isFullMenuId = (value: string) => UUID.test(value);

/** Maps each ID to its short code. An ID that is not a standard 36-character ID is kept as it is. */
export function menuCodes(ids: readonly string[]): Map<string, string> {
  const full = [...new Set(ids.filter(isFullMenuId))];
  let length = MIN_LENGTH;
  while (length < 32 && new Set(full.map((id) => compact(id).slice(0, length))).size !== full.length) length++;
  return new Map(ids.map((id) => [id, isFullMenuId(id) ? compact(id).slice(0, length) : id]));
}

/** The one ID a code stands for, or undefined when no ID or more than one ID starts with it. */
export function resolveMenuCode(code: string, ids: readonly string[]): string | undefined {
  const wanted = code.trim();
  if (ids.includes(wanted)) return wanted;
  const start = compact(wanted);
  if (start.length < MIN_LENGTH || !/^[0-9a-f]+$/.test(start)) return undefined;
  const matches = ids.filter((id) => compact(id).startsWith(start));
  return matches.length === 1 ? matches[0] : undefined;
}

type OrderItemInput = { menu_item_id?: unknown; option_ids?: unknown };

/** True when an order request names a dish or choice by something other than a full ID, so the menu must be read to convert it. */
export function orderUsesCodes(input: unknown): boolean {
  const items = (input as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return false;
  return (items as OrderItemInput[]).some((item) =>
    (typeof item?.menu_item_id === "string" && !isFullMenuId(item.menu_item_id)) ||
    (Array.isArray(item?.option_ids) && item.option_ids.some((id) => typeof id === "string" && !isFullMenuId(id))));
}

/** Converts the short codes in an order request back to full IDs. A code that matches nothing is refused by name, never guessed. */
export function expandOrderCodes<T>(input: T, itemIds: readonly string[], optionIds: readonly string[]): T {
  const items = (input as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return input;
  const expanded = (items as OrderItemInput[]).map((item) => {
    if (!item || typeof item !== "object") return item;
    const next: OrderItemInput = { ...item };
    if (typeof item.menu_item_id === "string") {
      const id = resolveMenuCode(item.menu_item_id, itemIds);
      if (!id) throw new Error(`No menu item has the ID ${item.menu_item_id}. Use the exact ID in brackets after the dish name on the menu; do not tell the customer the dish is unavailable.`);
      next.menu_item_id = id;
    }
    if (Array.isArray(item.option_ids)) {
      next.option_ids = item.option_ids.map((code) => {
        if (typeof code !== "string") return code;
        const id = resolveMenuCode(code, optionIds);
        if (!id) throw new Error(`No menu option has the ID ${code}. Use only the option IDs listed on that dish's menu line; put any other request in the item notes.`);
        return id;
      });
    }
    return next;
  });
  return { ...(input as object), items: expanded } as T;
}
