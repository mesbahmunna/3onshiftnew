export type RequestedOrderItem = {
  menu_item_id: string;
  quantity: number;
  option_ids?: string[] | undefined;
  notes?: string | undefined;
};

export type MenuItemRow = {
  id: string;
  name: string;
  price_cents: number;
  available: boolean;
  sold_out: boolean;
};

export type OptionGroupRow = {
  id: string;
  menu_item_id: string;
  name: string;
  required: boolean;
  minimum_choices: number;
  maximum_choices: number;
};

export type MenuOptionRow = {
  id: string;
  option_group_id: string;
  name: string;
  price_delta_cents: number;
  available: boolean;
};

export type OrderItemSnapshot = {
  menu_item_id: string;
  name: string;
  unit_price_cents: number;
  quantity: number;
  options: Array<{ id: string; name: string; price_delta_cents: number }>;
  notes: string;
  line_total_cents: number;
};

export function buildOrderSnapshots(input: {
  requested: RequestedOrderItem[];
  menuItems: MenuItemRow[];
  groups: OptionGroupRow[];
  options: MenuOptionRow[];
}): { items: OrderItemSnapshot[]; subtotalCents: number } {
  const items: OrderItemSnapshot[] = [];
  let subtotalCents = 0;

  for (const req of input.requested) {
    const item = input.menuItems.find((candidate) => candidate.id === req.menu_item_id);
    if (!item || !item.available || item.sold_out) {
      throw new Error(`"${item?.name ?? "That item"}" is currently unavailable.`);
    }

    const itemGroups = input.groups.filter((g) => g.menu_item_id === item.id);
    const chosenIds = req.option_ids ?? [];
    const chosenOptions: Array<{ id: string; name: string; price_delta_cents: number }> = [];

    for (const optionId of chosenIds) {
      const opt = input.options.find(
        (o) => o.id === optionId && itemGroups.some((g) => g.id === o.option_group_id),
      );
      if (!opt || !opt.available) {
        throw new Error(`One of the selected options for ${item.name} is unavailable.`);
      }
      chosenOptions.push({
        id: opt.id,
        name: opt.name,
        price_delta_cents: opt.price_delta_cents,
      });
    }

    for (const group of itemGroups) {
      const count = chosenOptions.filter((opt) =>
        input.options.some((row) => row.id === opt.id && row.option_group_id === group.id),
      ).length;
      const min = Math.max(group.minimum_choices, group.required ? 1 : 0);
      if (count < min || count > group.maximum_choices) {
        throw new Error(`Please choose ${group.name} for ${item.name}.`);
      }
    }

    const unitPrice =
      item.price_cents + chosenOptions.reduce((sum, opt) => sum + opt.price_delta_cents, 0);
    const qty = Math.max(1, Math.min(50, Math.round(req.quantity || 1)));
    const lineTotal = unitPrice * qty;
    subtotalCents += lineTotal;

    items.push({
      menu_item_id: item.id,
      name: item.name,
      unit_price_cents: unitPrice,
      quantity: qty,
      options: chosenOptions,
      notes: req.notes?.trim() ?? "",
      line_total_cents: lineTotal,
    });
  }

  return { items, subtotalCents };
}
