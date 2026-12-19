import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { getOpeningHours, saveOpeningHours } from "@/lib/workspace.functions";
import { DAYS } from "@/lib/format";

type HourRow = {
  day_of_week: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
  second_open_time: string | null;
  second_close_time: string | null;
};

const defaults: HourRow[] = DAYS.map((_, index) => ({ day_of_week: index, is_closed: false, open_time: "11:30", close_time: "21:00", second_open_time: null, second_close_time: null }));

export function OpeningHoursEditor({ restaurantId, onSaved }: { restaurantId: string; onSaved?: () => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["opening-hours", restaurantId], queryFn: () => getOpeningHours({ data: { restaurantId } }) });
  const [rows, setRows] = useState<HourRow[]>(defaults);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!query.data) return;
    setRows(DAYS.map((_, day) => {
      const row = query.data.find((item) => item.day_of_week === day);
      return row ? { day_of_week: day, is_closed: row.is_closed, open_time: row.open_time?.slice(0, 5) ?? null, close_time: row.close_time?.slice(0, 5) ?? null, second_open_time: row.second_open_time?.slice(0, 5) ?? null, second_close_time: row.second_close_time?.slice(0, 5) ?? null } : defaults[day]!;
    }));
  }, [query.data]);

  function update(day: number, patch: Partial<HourRow>) {
    setRows((current) => current.map((row) => row.day_of_week === day ? { ...row, ...patch } : row));
  }

  async function save() {
    setSaving(true);
    try {
      await saveOpeningHours({ data: { restaurantId, hours: rows } });
      await queryClient.invalidateQueries({ queryKey: ["opening-hours", restaurantId] });
      toast.success("Opening hours saved");
      onSaved?.();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save opening hours"); }
    finally { setSaving(false); }
  }

  if (query.isLoading) return <div className="flex justify-center py-10"><LoaderCircle className="animate-spin text-primary" /></div>;

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border bg-card">
        {rows.map((row) => (
          <div key={row.day_of_week} className="border-b p-4 last:border-0">
            <div className="flex items-center justify-between gap-4">
              <div><p className="text-sm font-semibold">{DAYS[row.day_of_week]}</p><p className="mt-0.5 text-xs text-muted-foreground">{row.is_closed ? "Closed all day" : "Open for calls and bookings"}</p></div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><span>{row.is_closed ? "Closed" : "Open"}</span><Switch checked={!row.is_closed} onCheckedChange={(open) => update(row.day_of_week, { is_closed: !open })} /></div>
            </div>
            {!row.is_closed && <div className="mt-4 space-y-3">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:max-w-sm"><Input type="time" value={row.open_time ?? ""} onChange={(e) => update(row.day_of_week, { open_time: e.target.value || null })} className="bg-background" /><span className="text-xs text-muted-foreground">to</span><Input type="time" value={row.close_time ?? ""} onChange={(e) => update(row.day_of_week, { close_time: e.target.value || null })} className="bg-background" /></div>
              {row.second_open_time !== null ? <div className="flex items-end gap-2"><div className="grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2 sm:max-w-sm"><Input type="time" value={row.second_open_time} onChange={(e) => update(row.day_of_week, { second_open_time: e.target.value || null })} className="bg-background" /><span className="text-xs text-muted-foreground">to</span><Input type="time" value={row.second_close_time ?? ""} onChange={(e) => update(row.day_of_week, { second_close_time: e.target.value || null })} className="bg-background" /></div><Button variant="ghost" size="icon" onClick={() => update(row.day_of_week, { second_open_time: null, second_close_time: null })} aria-label="Remove second opening period"><X /></Button></div> : <Button variant="ghost" size="sm" className="px-0 text-primary" onClick={() => update(row.day_of_week, { second_open_time: "17:00", second_close_time: "21:00" })}><Plus /> Add a second opening period</Button>}
            </div>}
          </div>
        ))}
      </div>
      <Button onClick={save} disabled={saving} className="mt-5 rounded-xl">{saving && <LoaderCircle className="animate-spin" />}Save opening hours</Button>
    </div>
  );
}
