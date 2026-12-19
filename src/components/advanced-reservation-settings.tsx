import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useRestaurant } from "./restaurant-provider";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Switch } from "./ui/switch";
import { updateRestaurant } from "@/lib/workspace.functions";
import { todayYmdInTimezone } from "@/lib/restaurant-rules";
import { getReservationExtras, saveSeatingArea, saveSpecialDate, removeSpecialDate } from "@/lib/reservation-settings.functions";

export function AdvancedReservationSettings() {
  const { restaurant, refresh } = useRestaurant();
  const seatingOn = restaurant?.reservation_seating_enabled ?? true;
  const restaurantId = restaurant?.id;
  const extras = useQuery({ queryKey: ["reservation-extras", restaurantId], queryFn: () => {
    if (!restaurantId) throw new Error("Select a restaurant");
    return getReservationExtras({ data: { restaurantId } });
  }, enabled: Boolean(restaurantId) });
  const [area, setArea] = useState({ name: "", capacity: 1000 });
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);
  const [date, setDate] = useState({ date: "", label: "", is_closed: true, open_time: "12:00", close_time: "21:00" });
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try { await action(); await extras.refetch(); toast.success("Reservation settings saved"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not save"); }
    finally { setBusy(false); }
  }
  async function addArea(event: FormEvent) {
    event.preventDefault();
    if (!restaurantId) return;
    await run(async () => { await saveSeatingArea({ data: { restaurantId, ...area, active: extras.data?.areas.find((row) => row.id === editingAreaId)?.active ?? true, ...(editingAreaId ? { id: editingAreaId } : {}) } }); setArea({ name: "", capacity: 1000 }); setEditingAreaId(null); });
  }
  async function addDate(event: FormEvent) {
    event.preventDefault();
    if (!restaurantId) return;
    await run(async () => { await saveSpecialDate({ data: { restaurantId, ...date, open_time: date.is_closed ? null : date.open_time, close_time: date.is_closed ? null : date.close_time } }); setDate({ ...date, date: "", label: "" }); });
  }
  if (!restaurantId) return null;
  return <div className="mt-7 space-y-7 border-t pt-7">
    {extras.isError && <p role="alert" className="text-sm text-destructive">Could not load seating areas or special dates.</p>}
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold">Seating areas</h3>
          <p className="mt-1 text-xs text-muted-foreground">{seatingOn ? "Guests and staff can choose a seating area when booking." : "Seating areas are off. Your saved areas are kept for later."}</p>
        </div>
        <Switch aria-label="Use seating areas" checked={seatingOn} disabled={busy} onCheckedChange={(checked) => run(async () => { await updateRestaurant({ data: { restaurantId, reservation_seating_enabled: checked } }); await refresh(); })} />
      </div>
      {seatingOn && <>
      <div className="divide-y">
        {extras.data?.areas.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 py-3">
          <span className={row.active ? "text-sm" : "text-sm text-muted-foreground"}>{row.name}{row.active ? "" : " · Off"}</span>
          <div className="flex items-center gap-3"><Button type="button" variant="ghost" size="icon" title="Edit seating area" aria-label={`Edit ${row.name}`} disabled={busy} onClick={() => { setArea({ name: row.name, capacity: row.capacity }); setEditingAreaId(row.id); }}><Pencil /></Button><Switch aria-label={`Enable ${row.name}`} checked={row.active} disabled={busy} onCheckedChange={(active) => run(() => saveSeatingArea({ data: { restaurantId, id: row.id, name: row.name, capacity: row.capacity, active } }))} /></div>
        </div>)}
      </div>
      <form onSubmit={addArea} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-2"><Label htmlFor="area-name">Area name</Label><Input id="area-name" required maxLength={120} value={area.name} onChange={(e) => setArea({ ...area, name: e.target.value })} /></div>
        <Button disabled={busy || extras.isPending}><Plus /> {editingAreaId ? "Save area" : "Add area"}</Button>
      </form>
      {editingAreaId && <Button type="button" variant="ghost" size="sm" onClick={() => { setEditingAreaId(null); setArea({ name: "", capacity: 1000 }); }}>Cancel editing</Button>}
      </>}
    </section>
    <section className="space-y-4 border-t pt-6">
      <h3 className="text-base font-semibold">Special / holiday dates</h3>
      <div className="divide-y">{extras.data?.dates.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 py-3 text-sm">
        <span>{new Date(`${row.date}T12:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} · {row.label || "Special date"} · {row.is_closed ? "Closed" : `${row.open_time?.slice(0,5)}–${row.close_time?.slice(0,5)}`}</span>
        <Button type="button" variant="ghost" size="icon" title="Remove special date" aria-label={`Remove ${row.date}`} disabled={busy} onClick={() => run(() => removeSpecialDate({ data: { restaurantId, id: row.id } }))}><Trash2 /></Button>
      </div>)}</div>
      <form onSubmit={addDate} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="special-date">Date</Label><Input id="special-date" type="date" required min={todayYmdInTimezone(restaurant?.timezone ?? "Australia/Melbourne")} value={date.date} onChange={(e) => setDate({ ...date, date: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="special-label">Name</Label><Input id="special-label" maxLength={120} value={date.label} onChange={(e) => setDate({ ...date, label: e.target.value })} /></div>
        </div>
        <label className="flex items-center justify-between gap-3 text-sm">Closed for bookings<Switch checked={date.is_closed} onCheckedChange={(is_closed) => setDate({ ...date, is_closed })} /></label>
        {!date.is_closed && <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2"><Label htmlFor="special-open">Opens</Label><Input id="special-open" type="time" required value={date.open_time} onChange={(e) => setDate({ ...date, open_time: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="special-close">Closes</Label><Input id="special-close" type="time" required value={date.close_time} onChange={(e) => setDate({ ...date, close_time: e.target.value })} /></div>
        </div>}
        <Button disabled={busy || extras.isPending}><Plus /> Save special date</Button>
      </form>
    </section>
  </div>;
}