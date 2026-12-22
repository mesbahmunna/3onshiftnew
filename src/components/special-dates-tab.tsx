import { useEffect, useState } from "react";
import { LoaderCircle, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveSpecialDatesBatch } from "@/lib/reservation-settings.functions";
import { todayYmdInTimezone } from "@/lib/restaurant-rules";

export type SpecialDateRecord = {
  id: string;
  date: string;
  label: string;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
};

type SpecialDateDraft = {
  localKey: string;
  id?: string;
  date: string;
  label: string;
  is_closed: boolean;
  open_time: string;
  close_time: string;
};

function toDraft(row: SpecialDateRecord): SpecialDateDraft {
  return {
    localKey: row.id,
    id: row.id,
    date: row.date,
    label: row.label ?? "",
    is_closed: row.is_closed,
    open_time: row.open_time ? row.open_time.slice(0, 5) : "09:00",
    close_time: row.close_time ? row.close_time.slice(0, 5) : "21:00",
  };
}

export function SpecialDatesTab({
  restaurantId,
  timezone,
  initialDates,
  disabled,
  readOnly,
  onSaved,
}: {
  restaurantId: string;
  timezone: string;
  initialDates: SpecialDateRecord[];
  disabled?: boolean;
  readOnly?: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const [rows, setRows] = useState<SpecialDateDraft[]>(() => initialDates.map(toDraft));
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRows(initialDates.map(toDraft));
    setRemovedIds([]);
  }, [initialDates]);

  const minDate = todayYmdInTimezone(timezone);
  const locked = Boolean(disabled || readOnly);

  function addRow() {
    setRows((prev) => [
      ...prev,
      {
        localKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: "",
        label: "",
        is_closed: false,
        open_time: "09:00",
        close_time: "21:00",
      },
    ]);
  }

  function updateRow(localKey: string, patch: Partial<SpecialDateDraft>) {
    setRows((prev) => prev.map((row) => (row.localKey === localKey ? { ...row, ...patch } : row)));
  }

  function removeRow(row: SpecialDateDraft) {
    setRows((prev) => prev.filter((item) => item.localKey !== row.localKey));
    if (row.id) {
      setRemovedIds((prev) => (prev.includes(row.id!) ? prev : [...prev, row.id!]));
    }
  }

  async function handleSave() {
    if (saving || locked) return;

    const nonEmpty = rows.filter((row) => row.date.trim() !== "");
    for (const row of nonEmpty) {
      if (
        !row.is_closed &&
        (!row.open_time || !row.close_time || row.close_time <= row.open_time)
      ) {
        toast.error(`Enter valid opening and closing times for ${row.date}`);
        return;
      }
    }

    setSaving(true);
    try {
      await saveSpecialDatesBatch({
        data: {
          restaurantId,
          dates: nonEmpty.map((row) => ({
            date: row.date,
            label: row.label.trim(),
            is_closed: row.is_closed,
            open_time: row.is_closed ? null : row.open_time,
            close_time: row.is_closed ? null : row.close_time,
          })),
          removedIds,
        },
      });
      setRemovedIds([]);
      await onSaved();
      toast.success("Special dates saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save special dates");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-3xl border bg-card p-6 shadow-sm">
      <div className="mb-5">
        <h2 className="font-sans text-2xl font-bold tracking-tight">Manage Special Dates</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Use special dates to override the weekly schedule for holidays or events. Leave the
          &ldquo;Open&rdquo; box unchecked to mark the date as closed.
        </p>
        {readOnly && (
          <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            Only the restaurant owner can add, edit, or delete special dates.
          </p>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
          <thead>
            <tr className="bg-sidebar text-xs font-semibold text-sidebar-foreground">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Open this day?</th>
              <th className="px-4 py-3">Schedule / Closed Message</th>
              <th className="px-4 py-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y bg-card">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No special dates added yet. Click &ldquo;Add Special Date&rdquo; below to add a
                  holiday or custom hours.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.localKey} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <Input
                      type="date"
                      min={row.id ? undefined : minDate}
                      value={row.date}
                      disabled={saving || locked}
                      onChange={(e) => updateRow(row.localKey, { date: e.target.value })}
                      className="h-9 max-w-[12rem]"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        checked={!row.is_closed}
                        disabled={saving || locked}
                        onChange={(e) => updateRow(row.localKey, { is_closed: !e.target.checked })}
                        className="size-4 rounded border-input accent-primary"
                      />
                      Open
                    </label>
                  </td>
                  <td className="px-4 py-3">
                    {!row.is_closed ? (
                      <div className="flex items-center gap-2">
                        <Input
                          type="time"
                          value={row.open_time}
                          disabled={saving || locked}
                          onChange={(e) => updateRow(row.localKey, { open_time: e.target.value })}
                          className="h-9 w-32"
                        />
                        <span className="text-xs text-muted-foreground">to</span>
                        <Input
                          type="time"
                          value={row.close_time}
                          disabled={saving || locked}
                          onChange={(e) => updateRow(row.localKey, { close_time: e.target.value })}
                          className="h-9 w-32"
                        />
                      </div>
                    ) : (
                      <Input
                        type="text"
                        maxLength={120}
                        placeholder="Custom closed message (optional)"
                        value={row.label}
                        disabled={saving || locked}
                        onChange={(e) => updateRow(row.localKey, { label: e.target.value })}
                        className="h-9 max-w-sm"
                      />
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Remove special date ${row.date || "row"}`}
                      disabled={saving || locked}
                      onClick={() => removeRow(row)}
                      className="size-8 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <X className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" onClick={addRow} disabled={saving || locked}>
          <Plus className="size-4" />
          Add Special Date
        </Button>
        <Button type="button" onClick={() => void handleSave()} disabled={saving || locked}>
          {saving && <LoaderCircle className="size-4 animate-spin" />}
          Save Special Dates
        </Button>
      </div>
    </section>
  );
}
