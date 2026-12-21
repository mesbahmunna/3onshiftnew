import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Copy, ExternalLink, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRestaurant } from "@/components/restaurant-provider";
import { getOpeningHours } from "@/lib/workspace.functions";
import { DAYS } from "@/lib/format";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";

export function ReservationSettingsTools() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;
  const hours = useQuery({
    queryKey: ["opening-hours", restaurantId],
    queryFn: () => {
      if (!restaurantId) throw new Error("Select a restaurant first");
      return getOpeningHours({ data: { restaurantId } });
    },
    enabled: Boolean(restaurantId),
  });
  if (!restaurant) return null;
  const bookingPath = `/reserve/${encodeURIComponent(restaurant.slug)}`;
  const bookingUrl = new URL(bookingPath, PHONE_PUBLIC_ORIGIN).href;
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(bookingUrl);
      toast.success("Booking link copied");
    } catch {
      toast.error("Could not copy the link. Open the booking page to copy its address.");
    }
  }
  return (
    <div className="mt-8 space-y-7 border-t pt-7">
      <section aria-labelledby="reservation-hours-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3
            id="reservation-hours-title"
            className="flex items-center gap-2 text-base font-semibold"
          >
            <CalendarDays className="size-4 text-muted-foreground" /> Booking hours
          </h3>
          <Button asChild variant="outline" size="sm">
            <Link to="/settings" search={{ tab: "hours" }}>
              Edit opening hours
            </Link>
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {restaurant.timezone.replaceAll("_", " ")}
        </p>
        {hours.isPending ? (
          <div role="status" className="flex items-center gap-2 py-5 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" /> Loading booking hours…
          </div>
        ) : hours.isError ? (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center gap-3 text-sm text-destructive"
          >
            <span>Booking hours could not be loaded.</span>
            <Button variant="outline" size="sm" onClick={() => hours.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <dl className="mt-3 divide-y border-y">
            {DAYS.map((day, index) => {
              const row = hours.data?.find((hour) => hour.day_of_week === index);
              const periods =
                row && !row.is_closed
                  ? [
                      [row.open_time, row.close_time],
                      [row.second_open_time, row.second_close_time],
                    ].flatMap(([open, close]) =>
                      open && close ? [`${open.slice(0, 5)}–${close.slice(0, 5)}`] : [],
                    )
                  : [];
              return (
                <div key={day} className="grid grid-cols-[7rem_1fr] gap-3 py-2.5 text-sm">
                  <dt className="font-medium">{day}</dt>
                  <dd className="text-muted-foreground">
                    {!row
                      ? "Not set"
                      : row.is_closed
                        ? "Closed"
                        : periods.join(" / ") || "Hours missing"}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </section>
      <section aria-labelledby="reservation-link-title" className="border-t pt-6">
        <h3 id="reservation-link-title" className="text-base font-semibold">
          Guest bookings
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={bookingPath} target="_blank" rel="noreferrer">
              <ExternalLink /> Open booking page
            </a>
          </Button>
          <Button variant="outline" size="sm" onClick={copyLink}>
            <Copy /> Copy booking link
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/reservations">
              <CalendarDays /> Manage reservations
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
