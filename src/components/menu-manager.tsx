import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, LoaderCircle, Pencil, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { AiMenuImportDialog } from "@/components/ai-menu-import";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRestaurant } from "@/components/restaurant-provider";
import {
  deleteMenuItem,
  deleteMenuSection,
  getMenu,
  saveMenuItem,
  saveMenuSection,
  updateMenuItemAvailability,
} from "@/lib/menu.functions";
import { formatAud } from "@/lib/format";
import { cn } from "@/lib/utils";

type Menu = Awaited<ReturnType<typeof getMenu>>;
type OptionDraft = { id: string | undefined; name: string; price: string; available: boolean };
type GroupDraft = {
  id: string | undefined;
  name: string;
  required: boolean;
  minimum: number;
  maximum: number;
  options: OptionDraft[];
};
type ItemDraft = {
  id: string | undefined;
  sectionId: string;
  name: string;
  description: string;
  price: string;
  dietaryLabels: string;
  allergenNotes: string;
  available: boolean;
  soldOut: boolean;
  optionGroups: GroupDraft[];
};

const emptyDraft = (sectionId: string): ItemDraft => ({
  id: undefined,
  sectionId,
  name: "",
  description: "",
  price: "",
  dietaryLabels: "",
  allergenNotes: "",
  available: true,
  soldOut: false,
  optionGroups: [],
});

export function MenuManager({
  compact = false,
  onChanged,
}: {
  compact?: boolean;
  onChanged?: () => void;
}) {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant!.id;
  const queryClient = useQueryClient();
  const menuQuery = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu({ data: { restaurantId } }),
  });
  const [search, setSearch] = useState("");
  const [newSection, setNewSection] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [draft, setDraft] = useState<ItemDraft | null>(null);

  const filteredItems = useMemo(
    () =>
      menuQuery.data?.items.filter((item) =>
        `${item.name} ${item.description}`.toLowerCase().includes(search.toLowerCase()),
      ) ?? [],
    [menuQuery.data, search],
  );

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["menu", restaurantId] });
    onChanged?.();
  }

  async function addSection() {
    if (!newSection.trim()) return;
    setBusy(true);
    try {
      await saveMenuSection({
        data: { restaurantId, name: newSection, position: menuQuery.data?.sections.length ?? 0 },
      });
      setNewSection("");
      await refresh();
      toast.success("Menu section added");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add section");
    } finally {
      setBusy(false);
    }
  }

  function editItem(item: Menu["items"][number], duplicate = false) {
    const groups = menuQuery.data?.groups.filter((group) => group.menu_item_id === item.id) ?? [];
    setDraft({
      id: duplicate ? undefined : item.id,
      sectionId: item.section_id,
      name: duplicate ? `${item.name} (copy)` : item.name,
      description: item.description,
      price: (item.price_cents / 100).toFixed(2),
      dietaryLabels: item.dietary_labels.join(", "),
      allergenNotes: item.allergen_notes,
      available: item.available,
      soldOut: item.sold_out,
      optionGroups: groups.map((group) => ({
        id: duplicate ? undefined : group.id,
        name: group.name,
        required: group.required,
        minimum: group.minimum_choices,
        maximum: group.maximum_choices,
        options: (
          menuQuery.data?.options.filter((option) => option.option_group_id === group.id) ?? []
        ).map((option) => ({
          id: duplicate ? undefined : option.id,
          name: option.name,
          price: (option.price_delta_cents / 100).toFixed(2),
          available: option.available,
        })),
      })),
    });
  }

  async function saveItem() {
    if (!draft) return;
    const price = Math.round(Number(draft.price) * 100);
    if (!draft.name.trim() || !Number.isFinite(price) || price < 0) {
      toast.error("Add an item name and a valid price");
      return;
    }
    if (
      draft.optionGroups.some(
        (group) =>
          !group.name.trim() ||
          group.options.some(
            (option) => !option.name.trim() || !Number.isFinite(Number(option.price)),
          ),
      )
    ) {
      toast.error("Complete each option name and price");
      return;
    }
    setBusy(true);
    try {
      await saveMenuItem({
        data: {
          id: draft.id,
          restaurantId,
          sectionId: draft.sectionId,
          name: draft.name,
          description: draft.description,
          priceCents: price,
          available: draft.available,
          soldOut: draft.soldOut,
          dietaryLabels: draft.dietaryLabels
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean),
          allergenNotes: draft.allergenNotes,
          position:
            menuQuery.data?.items.filter((item) => item.section_id === draft.sectionId).length ?? 0,
          optionGroups: draft.optionGroups.map((group, groupIndex) => ({
            id: group.id,
            name: group.name,
            required: group.required,
            minimum_choices: group.minimum,
            maximum_choices: group.maximum,
            position: groupIndex,
            options: group.options.map((option, optionIndex) => ({
              id: option.id,
              name: option.name,
              price_delta_cents: Math.round(Number(option.price) * 100),
              available: option.available,
              position: optionIndex,
            })),
          })),
        },
      });
      setDraft(null);
      await refresh();
      toast.success("Menu item saved", {
        description: "Future calls will use the latest details.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save item");
    } finally {
      setBusy(false);
    }
  }

  if (menuQuery.isLoading)
    return (
      <div className="flex justify-center py-20">
        <LoaderCircle className="size-6 animate-spin text-primary" />
      </div>
    );
  if (menuQuery.error)
    return (
      <div className="rounded-2xl border bg-card p-6 text-sm text-destructive">
        {menuQuery.error.message}
      </div>
    );
  const menu = menuQuery.data!;

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your menu…"
            className="h-11 rounded-xl bg-card pl-9"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-xl"
          onClick={() => setAiOpen(true)}
        >
          <Sparkles className="text-primary" /> Quick import
        </Button>
        <Button
          className="h-11 rounded-xl"
          disabled={!menu.sections.length}
          onClick={() => setDraft(emptyDraft(menu.sections[0]!.id))}
        >
          <Plus /> Add menu item
        </Button>
      </div>

      <div className="mb-8 rounded-2xl border bg-card p-4">
        <Label htmlFor="new-section" className="text-xs">
          New menu section
        </Label>
        <div className="mt-2 flex gap-2">
          <Input
            id="new-section"
            value={newSection}
            onChange={(e) => setNewSection(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void addSection();
            }}
            placeholder="e.g. Mains, Pizza or Drinks"
            className="bg-background"
          />
          <Button variant="secondary" onClick={addSection} disabled={busy || !newSection.trim()}>
            <Plus /> Add section
          </Button>
        </div>
      </div>

      {!menu.sections.length ? (
        <EmptyMenu
          onAdd={() => {
            setNewSection("Mains");
          }}
          onAiImport={() => setAiOpen(true)}
        />
      ) : (
        menu.sections.map((section) => {
          const items = filteredItems.filter((item) => item.section_id === section.id);
          return (
            <section key={section.id} className="mb-9">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight">{section.name}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {items.length} {items.length === 1 ? "item" : "items"}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDraft(emptyDraft(section.id))}
                  >
                    <Plus /> Add item
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${section.name}`}
                    onClick={async () => {
                      if (!window.confirm(`Delete ${section.name} and all its items?`)) return;
                      await deleteMenuSection({ data: { id: section.id, restaurantId } });
                      await refresh();
                    }}
                  >
                    <Trash2 className="text-destructive" />
                  </Button>
                </div>
              </div>
              {items.length ? (
                compact ? (
                  <div className="overflow-hidden rounded-2xl border bg-card">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Item</TableHead>
                          <TableHead className="w-28">Price</TableHead>
                          <TableHead className="w-40">Availability</TableHead>
                          <TableHead className="w-24 text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.map((item) => {
                          const groups = menu.groups.filter(
                            (group) => group.menu_item_id === item.id,
                          );
                          return (
                            <TableRow key={item.id} className={cn(!item.available && "opacity-60")}>
                              <TableCell>
                                <div className="font-medium">{item.name}</div>
                                {item.description && (
                                  <p className="line-clamp-1 text-xs text-muted-foreground">
                                    {item.description}
                                  </p>
                                )}
                                {groups.length > 0 && (
                                  <span className="mt-1 inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                    {groups.length} option{" "}
                                    {groups.length === 1 ? "group" : "groups"}
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="font-semibold text-primary">
                                {formatAud(item.price_cents)}
                              </TableCell>
                              <TableCell>
                                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                                  <Switch
                                    checked={item.available}
                                    onCheckedChange={async (checked) => {
                                      await updateMenuItemAvailability({
                                        data: { id: item.id, restaurantId, available: checked },
                                      });
                                      await refresh();
                                    }}
                                    aria-label={`Toggle availability for ${item.name}`}
                                  />
                                  <span
                                    className={
                                      item.available ? "text-foreground" : "text-muted-foreground"
                                    }
                                  >
                                    {item.available ? "Available" : "Not available"}
                                  </span>
                                </label>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="inline-flex gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => editItem(item)}
                                    aria-label={`Edit ${item.name}`}
                                  >
                                    <Pencil />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={async () => {
                                      if (!window.confirm(`Delete ${item.name}?`)) return;
                                      await deleteMenuItem({ data: { id: item.id, restaurantId } });
                                      await refresh();
                                    }}
                                    aria-label={`Delete ${item.name}`}
                                  >
                                    <Trash2 className="text-destructive" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {items.map((item) => {
                      const groups = menu.groups.filter((group) => group.menu_item_id === item.id);
                      return (
                        <article
                          key={item.id}
                          className={cn(
                            "rounded-2xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md",
                            (!item.available || item.sold_out) && "opacity-70",
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="font-sans text-base font-semibold">{item.name}</h3>
                              <p className="mt-1 font-display text-lg font-semibold text-primary">
                                {formatAud(item.price_cents)}
                              </p>
                            </div>
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide",
                                item.sold_out
                                  ? "bg-destructive/10 text-destructive"
                                  : item.available
                                    ? "bg-secondary text-secondary-foreground"
                                    : "bg-muted text-muted-foreground",
                              )}
                            >
                              {item.sold_out ? "Sold out" : item.available ? "Available" : "Hidden"}
                            </span>
                          </div>
                          <p className="mt-3 line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground">
                            {item.description || "No description added."}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {item.dietary_labels.map((label) => (
                              <span
                                key={label}
                                className="rounded-md bg-secondary px-2 py-1 text-[10px] font-medium text-secondary-foreground"
                              >
                                {label}
                              </span>
                            ))}
                            {groups.length > 0 && (
                              <span className="rounded-md bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground">
                                {groups.length} option {groups.length === 1 ? "group" : "groups"}
                              </span>
                            )}
                          </div>
                          <div className="mt-5 flex items-center justify-between gap-2 border-t pt-4">
                            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                              <Switch
                                checked={item.available}
                                onCheckedChange={async (checked) => {
                                  await updateMenuItemAvailability({
                                    data: { id: item.id, restaurantId, available: checked },
                                  });
                                  await refresh();
                                }}
                                aria-label={`Toggle availability for ${item.name}`}
                              />
                              <span
                                className={
                                  item.available ? "text-foreground" : "text-muted-foreground"
                                }
                              >
                                {item.available ? "Available" : "Not available"}
                              </span>
                            </label>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => editItem(item, true)}
                                aria-label={`Duplicate ${item.name}`}
                              >
                                <Copy />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => editItem(item)}
                                aria-label={`Edit ${item.name}`}
                              >
                                <Pencil />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={async () => {
                                  if (!window.confirm(`Delete ${item.name}?`)) return;
                                  await deleteMenuItem({ data: { id: item.id, restaurantId } });
                                  await refresh();
                                }}
                                aria-label={`Delete ${item.name}`}
                              >
                                <Trash2 className="text-destructive" />
                              </Button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )
              ) : (
                <div className="rounded-2xl border border-dashed p-7 text-center text-sm text-muted-foreground">
                  No items match this section.{" "}
                  <button
                    className="font-semibold text-primary"
                    onClick={() => setDraft(emptyDraft(section.id))}
                  >
                    Add the first item
                  </button>
                </div>
              )}
            </section>
          );
        })
      )}

      <Dialog
        open={!!draft}
        onOpenChange={(open) => {
          if (!open) setDraft(null);
        }}
      >
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto rounded-3xl p-0">
          {draft && (
            <div>
              <DialogHeader className="border-b p-6">
                <DialogTitle className="font-display text-2xl">
                  {draft.id ? "Edit menu item" : "Add menu item"}
                </DialogTitle>
                <DialogDescription>
                  These details are what the receptionist uses on future calls.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-6 p-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Item name</Label>
                    <Input
                      aria-label="Item name"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      placeholder="Margherita pizza"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Price (AUD)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                        $
                      </span>
                      <Input
                        aria-label="Price (AUD)"
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.price}
                        onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                        className="pl-7"
                        placeholder="19.00"
                      />
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Section</Label>
                  <select
                    aria-label="Section"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={draft.sectionId}
                    onChange={(e) => setDraft({ ...draft, sectionId: e.target.value })}
                  >
                    {menu.sections.map((section) => (
                      <option key={section.id} value={section.id}>
                        {section.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Description</Label>
                  <Textarea
                    aria-label="Description"
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    placeholder="Ingredients, preparation and anything a caller should know"
                    rows={3}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Dietary labels</Label>
                    <Input
                      aria-label="Dietary labels"
                      value={draft.dietaryLabels}
                      onChange={(e) => setDraft({ ...draft, dietaryLabels: e.target.value })}
                      placeholder="Vegetarian, vegan, gluten-free"
                    />
                    <p className="text-xs text-muted-foreground">Separate labels with commas.</p>
                  </div>
                  <div className="space-y-2">
                    <Label>Allergen or ingredient notes</Label>
                    <Input
                      aria-label="Allergen or ingredient notes"
                      value={draft.allergenNotes}
                      onChange={(e) => setDraft({ ...draft, allergenNotes: e.target.value })}
                      placeholder="Contains dairy and wheat"
                    />
                  </div>
                </div>
                <div className="grid gap-4 rounded-2xl bg-muted p-4 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-4 text-sm font-medium">
                    Visible on the menu
                    <Switch
                      checked={draft.available}
                      onCheckedChange={(available) => setDraft({ ...draft, available })}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-4 text-sm font-medium">
                    Currently sold out
                    <Switch
                      checked={draft.soldOut}
                      onCheckedChange={(soldOut) => setDraft({ ...draft, soldOut })}
                    />
                  </label>
                </div>
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h3 className="font-sans text-base font-semibold">
                        Sizes, extras and choices
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Add optional or required choices for this item.
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          optionGroups: [
                            ...draft.optionGroups,
                            {
                              id: undefined,
                              name: "Choose a size",
                              required: true,
                              minimum: 1,
                              maximum: 1,
                              options: [
                                { id: undefined, name: "Regular", price: "0.00", available: true },
                              ],
                            },
                          ],
                        })
                      }
                    >
                      <Plus /> Add choice group
                    </Button>
                  </div>
                  <div className="space-y-4">
                    {draft.optionGroups.map((group, groupIndex) => (
                      <div key={groupIndex} className="rounded-2xl border p-4">
                        <div className="flex items-start gap-2">
                          <div className="flex-1 space-y-3">
                            <Input
                              value={group.name}
                              onChange={(e) =>
                                updateGroup(draft, setDraft, groupIndex, { name: e.target.value })
                              }
                              placeholder="e.g. Size or Extra toppings"
                            />
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <Label className="text-xs">Minimum choices</Label>
                                <Input
                                  type="number"
                                  min={0}
                                  max={50}
                                  value={group.minimum}
                                  onChange={(e) =>
                                    updateGroup(draft, setDraft, groupIndex, {
                                      minimum: Number(e.target.value),
                                    })
                                  }
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Maximum choices</Label>
                                <Input
                                  type="number"
                                  min={1}
                                  max={50}
                                  value={group.maximum}
                                  onChange={(e) =>
                                    updateGroup(draft, setDraft, groupIndex, {
                                      maximum: Number(e.target.value),
                                    })
                                  }
                                />
                              </div>
                            </div>
                            <label className="flex items-center gap-2 text-sm">
                              <Switch
                                checked={group.required}
                                onCheckedChange={(required) =>
                                  updateGroup(draft, setDraft, groupIndex, {
                                    required,
                                    minimum: required ? Math.max(1, group.minimum) : group.minimum,
                                  })
                                }
                              />{" "}
                              Caller must choose
                            </label>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                optionGroups: draft.optionGroups.filter(
                                  (_, index) => index !== groupIndex,
                                ),
                              })
                            }
                            aria-label="Remove choice group"
                          >
                            <X />
                          </Button>
                        </div>
                        <div className="mt-4 space-y-2 border-t pt-4">
                          {group.options.map((option, optionIndex) => (
                            <div key={optionIndex} className="flex items-center gap-2">
                              <Input
                                value={option.name}
                                onChange={(e) =>
                                  updateOption(draft, setDraft, groupIndex, optionIndex, {
                                    name: e.target.value,
                                  })
                                }
                                placeholder="Option name"
                              />
                              <div className="relative w-32 shrink-0">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                  +$
                                </span>
                                <Input
                                  type="number"
                                  step="0.01"
                                  value={option.price}
                                  onChange={(e) =>
                                    updateOption(draft, setDraft, groupIndex, optionIndex, {
                                      price: e.target.value,
                                    })
                                  }
                                  className="pl-8"
                                  aria-label="Additional price"
                                />
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() =>
                                  updateGroup(draft, setDraft, groupIndex, {
                                    options: group.options.filter(
                                      (_, index) => index !== optionIndex,
                                    ),
                                  })
                                }
                                aria-label="Remove option"
                              >
                                <X />
                              </Button>
                            </div>
                          ))}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-primary"
                            onClick={() =>
                              updateGroup(draft, setDraft, groupIndex, {
                                options: [
                                  ...group.options,
                                  { id: undefined, name: "", price: "0.00", available: true },
                                ],
                              })
                            }
                          >
                            <Plus /> Add option
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-card p-5">
                <Button variant="outline" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button onClick={saveItem} disabled={busy}>
                  {busy && <LoaderCircle className="animate-spin" />}Save menu item
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AiMenuImportDialog
        open={aiOpen}
        onOpenChange={setAiOpen}
        restaurantId={restaurantId}
        onImported={refresh}
      />
    </div>
  );
}

function updateGroup(
  draft: ItemDraft,
  setDraft: (draft: ItemDraft) => void,
  index: number,
  patch: Partial<GroupDraft>,
) {
  setDraft({
    ...draft,
    optionGroups: draft.optionGroups.map((group, groupIndex) =>
      groupIndex === index ? { ...group, ...patch } : group,
    ),
  });
}
function updateOption(
  draft: ItemDraft,
  setDraft: (draft: ItemDraft) => void,
  groupIndex: number,
  optionIndex: number,
  patch: Partial<OptionDraft>,
) {
  setDraft({
    ...draft,
    optionGroups: draft.optionGroups.map((group, index) =>
      index === groupIndex
        ? {
            ...group,
            options: group.options.map((option, index2) =>
              index2 === optionIndex ? { ...option, ...patch } : option,
            ),
          }
        : group,
    ),
  });
}
function EmptyMenu({ onAdd, onAiImport }: { onAdd: () => void; onAiImport: () => void }) {
  return (
    <div className="rounded-3xl border border-dashed bg-card px-6 py-16 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
        <Sparkles />
      </span>
      <h2 className="mt-5 text-2xl font-semibold">Start with a menu section</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        Upload a menu PDF or photo, paste your menu text, or add sections manually.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button onClick={onAiImport}>
          <Sparkles /> Import from PDF or text
        </Button>
        <Button variant="outline" onClick={onAdd}>
          Use “Mains” to get started
        </Button>
      </div>
    </div>
  );
}
