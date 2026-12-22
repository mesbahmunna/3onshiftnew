import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getManagedBooking, changeManagedBooking } from "@/lib/reservation-management.functions";
import { BOOKING_TOKEN_PATTERN } from "@/lib/reservation-rules";
import { formatDateTime } from "@/lib/format";
import { zonedDateTimeToUtc, todayYmdInTimezone } from "@/lib/restaurant-rules";

export const Route = createFileRoute("/booking-manage")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search["token"] === "string" ? search["token"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Manage your table booking | 3onShift" },
      {
        name: "description",
        content: "View, reschedule or cancel your 3onShift restaurant booking securely.",
      },
      { property: "og:title", content: "Manage your table booking | 3onShift" },
      { property: "og:description", content: "View and update your restaurant table reservation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ManageBooking,
});

function ManageBooking() {
  const { token } = Route.useSearch();
  const query = useQuery({
    queryKey: ["managed-booking", token],
    queryFn: () => {
      if (!BOOKING_TOKEN_PATTERN.test(token))
        throw new Error(
          "This booking link is invalid or has expired. Please contact the restaurant.",
        );
      return getManagedBooking({ data: { token } });
    },
    retry: false,
  });
  const [start, setStart] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  async function change(action: "cancel" | "reschedule") {
    if (!query.data || busy) return;
    setBusy(true);
    setError(null);
    try {
      await changeManagedBooking({
        data: {
          token,
          action,
          ...(action === "reschedule"
            ? { start: zonedDateTimeToUtc(start, query.data.timezone) }
            : {}),
        },
      });
      await query.refetch();
      setConfirmCancel(false);
      setStart("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update booking");
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void change("reschedule");
  }
  return (
    <main className="mx-auto max-w-lg space-y-6 px-5 py-10">
      <CalendarDays className="size-7 text-primary" />
      <h1 className="text-3xl font-semibold">{query.data?.restaurantName ?? "Your booking"}</h1>
      {query.isPending ? (
        <LoaderCircle className="animate-spin" />
      ) : query.isError ? (
        <p role="alert" className="text-destructive">
          {query.error.message}
        </p>
      ) : (
        <>
          <dl className="space-y-3 border-y py-5 text-sm">
            <div>
              <dt className="text-muted-foreground">Reservation</dt>
              <dd>{query.data.number}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Date and time</dt>
              <dd>{formatDateTime(query.data.start, query.data.timezone)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Guests</dt>
              <dd>{query.data.partySize}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Status</dt>
              <dd className="capitalize">{query.data.status}</dd>
            </div>
          </dl>
          {query.data.canChange ? (
            <>
              <form onSubmit={submit} className="space-y-3">
                <Label htmlFor="new-booking-time">
                  New date and time · {query.data.timezone.replaceAll("_", " ")}
                </Label>
                <Input
                  id="new-booking-time"
                  type="datetime-local"
                  min={`${todayYmdInTimezone(query.data.timezone)}T00:00`}
                  required
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
                <Button disabled={busy}>Reschedule booking</Button>
              </form>
              {confirmCancel ? (
                <div className="space-y-3 border-t pt-4">
                  <p>Cancel this reservation?</p>
                  <div className="flex gap-3">
                    <Button variant="destructive" disabled={busy} onClick={() => change("cancel")}>
                      Yes, cancel booking
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => setConfirmCancel(false)}
                    >
                      Keep booking
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="outline" disabled={busy} onClick={() => setConfirmCancel(true)}>
                  Cancel booking
                </Button>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Online changes are unavailable for this booking. Contact the restaurant if you need
              help.
            </p>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </main>
  );
}
