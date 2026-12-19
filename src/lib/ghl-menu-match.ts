import type {
  MenuItemRow,
  MenuOptionRow,
  OptionGroupRow,
  RequestedOrderItem,
} from "./widget-order";

export type GhlRequestedItemInput = {
  menu_item_id?: string | undefined;
  item_name?: string | undefined;
  quantity?: number | undefined;
  option_ids?: string[] | undefined;
  option_names?: string[] | undefined;
  notes?: string | undefined;
};

function normalizeLabel(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchMenuItem(req: GhlRequestedItemInput, menuItems: MenuItemRow[]): MenuItemRow {
  if (req.menu_item_id?.trim()) {
    const byId = menuItems.find((m) => m.id === req.menu_item_id!.trim());
    if (!byId) {
      throw new Error(
        `Menu item ID "${req.menu_item_id}" was not found on this restaurant's menu.`,
      );
    }
    return byId;
  }

  const rawName = req.item_name?.trim() ?? "";
  const needle = normalizeLabel(rawName);
  if (!needle) {
    throw new Error("Each ordered item must include item_name or menu_item_id.");
  }

  const exact = menuItems.filter((m) => normalizeLabel(m.name) === needle);
  if (exact.length === 1) return exact[0]!;
  if (exact.length > 1) {
    const activeExact = exact.filter((m) => m.available && !m.sold_out);
    if (activeExact.length === 1) return activeExact[0]!;
    throw new Error(
      `Multiple dishes match "${rawName}": ${exact.map((m) => m.name).join(", ")}. Please ask the customer to clarify.`,
    );
  }

  const partial = menuItems.filter((m) => {
    const hay = normalizeLabel(m.name);
    return hay.includes(needle) || needle.includes(hay);
  });
  if (partial.length === 1) return partial[0]!;
  if (partial.length > 1) {
    const choices = partial
      .slice(0, 4)
      .map((m) => m.name)
      .join(", ");
    throw new Error(
      `Multiple dishes match "${rawName}" (${choices}). Ask the customer which exact dish they want.`,
    );
  }

  throw new Error(`"${rawName}" could not be found on the menu.`);
}

function matchOptionIdsForItem(
  item: MenuItemRow,
  req: GhlRequestedItemInput,
  groups: OptionGroupRow[],
  options: MenuOptionRow[],
): string[] {
  const itemGroups = groups.filter((g) => g.menu_item_id === item.id);
  const itemOptions = options.filter((o) => itemGroups.some((g) => g.id === o.option_group_id));
  const resolved: string[] = [];

  for (const id of req.option_ids ?? []) {
    const opt = itemOptions.find((o) => o.id === id.trim());
    if (!opt) {
      throw new Error(`Option ID "${id}" is not valid for "${item.name}".`);
    }
    resolved.push(opt.id);
  }

  for (const rawOpt of req.option_names ?? []) {
    const needle = normalizeLabel(rawOpt);
    if (!needle) continue;
    const exact = itemOptions.filter((o) => normalizeLabel(o.name) === needle);
    if (exact.length === 1) {
      resolved.push(exact[0]!.id);
      continue;
    }
    if (exact.length > 1) {
      const avail = exact.filter((o) => o.available);
      if (avail.length === 1) {
        resolved.push(avail[0]!.id);
        continue;
      }
      throw new Error(
        `Multiple options match "${rawOpt}" for "${item.name}". Ask the customer which option group they mean.`,
      );
    }

    const partial = itemOptions.filter((o) => {
      const hay = normalizeLabel(o.name);
      return hay.includes(needle) || needle.includes(hay);
    });
    if (partial.length === 1) {
      resolved.push(partial[0]!.id);
      continue;
    }
    if (partial.length > 1) {
      throw new Error(
        `Multiple options match "${rawOpt}" for "${item.name}" (${partial.map((o) => o.name).join(", ")}). Ask the customer to specify.`,
      );
    }
    throw new Error(`Option "${rawOpt}" is not available for "${item.name}".`);
  }

  return resolved;
}

/**
 * Resolves GHL Voice AI order items (passed by dish/option name or ID) into exact menu IDs
 * so buildOrderSnapshots enforces pricing, availability, and option group rules.
 */
export function resolveGhlOrderItems(input: {
  requested: GhlRequestedItemInput[];
  menuItems: MenuItemRow[];
  groups: OptionGroupRow[];
  options: MenuOptionRow[];
}): RequestedOrderItem[] {
  return input.requested.map((req) => {
    const item = matchMenuItem(req, input.menuItems);
    if (!item.available || item.sold_out) {
      throw new Error(`"${item.name}" is currently sold out or unavailable.`);
    }
    const optionIds = matchOptionIdsForItem(item, req, input.groups, input.options);
    return {
      menu_item_id: item.id,
      quantity: Math.max(1, Math.min(50, Math.round(req.quantity ?? 1))),
      option_ids: optionIds,
      notes: req.notes?.trim() ?? "",
    };
  });
}
