import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DAYS, formatAud } from "@/lib/format";

function formatTime(raw: string | null | undefined): string {
  if (!raw) return "";
  const [hStr, mStr] = raw.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return raw;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

const getKnowledgeBase = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().trim().min(1).max(160) }))
  .handler(async ({ data }) => {
    const { loadRestaurantKnowledgeBase } = await import("@/lib/ghl.server");
    return loadRestaurantKnowledgeBase(data.slug);
  });

export const Route = createFileRoute("/kb/$slug")({
  loader: ({ params }) => getKnowledgeBase({ data: { slug: params.slug } }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.restaurant.name} — Menu & Restaurant Info | 3onShift`
          : "Restaurant Knowledge Base | 3onShift",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: KnowledgeBasePage,
});

function KnowledgeBasePage() {
  const data = Route.useLoaderData();
  if (!data) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12 text-foreground">
        <h1 className="text-2xl font-semibold">Restaurant not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Check the restaurant slug in your Knowledge Base URL.
        </p>
      </main>
    );
  }

  const r = data.restaurant;
  const faqs = Array.isArray(r.common_questions)
    ? (r.common_questions as Array<{ question?: string; answer?: string }>)
    : [];

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-10 text-foreground">
      <header className="border-b pb-6">
        <h1 className="text-3xl font-bold">{r.name}</h1>
        {r.description && <p className="mt-2 text-base text-muted-foreground">{r.description}</p>}
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-semibold">Cuisine</dt>
            <dd>{r.cuisine_type || "Restaurant"}</dd>
          </div>
          <div>
            <dt className="font-semibold">Phone</dt>
            <dd>{r.phone || r.phone_number || "Not listed"}</dd>
          </div>
          <div>
            <dt className="font-semibold">Address</dt>
            <dd>
              {[r.address_line1, r.suburb, r.state, r.postcode].filter(Boolean).join(", ")}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Time zone</dt>
            <dd>{r.timezone}</dd>
          </div>
        </dl>
      </header>

      <section>
        <h2 className="text-xl font-semibold">Opening Hours</h2>
        <ul className="mt-3 space-y-1.5 text-sm">
          {DAYS.map((dayName, dayIndex) => {
            const row = data.openingHours.find((h) => h.day_of_week === dayIndex);
            if (!row || row.is_closed) {
              return (
                <li key={dayName}>
                  <strong>{dayName}:</strong> Closed
                </li>
              );
            }
            const first = `${formatTime(row.open_time)} – ${formatTime(row.close_time)}`;
            const second =
              row.second_open_time && row.second_close_time
                ? ` and ${formatTime(row.second_open_time)} – ${formatTime(row.second_close_time)}`
                : "";
            return (
              <li key={dayName}>
                <strong>{dayName}:</strong> {first}
                {second}
              </li>
            );
          })}
        </ul>
        {data.specialDates.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">Special &amp; Holiday Dates</h3>
            <ul className="mt-1 space-y-1 text-sm">
              {data.specialDates.map((d) => (
                <li key={d.date}>
                  <strong>{d.date}:</strong>{" "}
                  {d.is_closed
                    ? "Closed"
                    : `${formatTime(d.open_time)} – ${formatTime(d.close_time)}`}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-xl font-semibold">Ordering, Delivery &amp; Table Bookings</h2>
        <ul className="mt-3 space-y-1.5 text-sm">
          <li>
            <strong>Pickup:</strong>{" "}
            {r.pickup_enabled
              ? `Available (ready in about ${r.pickup_preparation_minutes} minutes)`
              : "Not available"}
          </li>
          <li>
            <strong>Delivery:</strong>{" "}
            {r.delivery_enabled
              ? `Available (ETA ~${r.delivery_eta_minutes} minutes, fee ${formatAud(r.delivery_fee_cents)}, minimum ${formatAud(r.delivery_minimum_cents)})`
              : "Not available"}
          </li>
          {r.delivery_enabled && data.deliveryAreas.length > 0 && (
            <li>
              <strong>Delivery areas (postcodes):</strong>{" "}
              {data.deliveryAreas
                .map((a) => (a.suburb ? `${a.suburb} (${a.postcode})` : a.postcode))
                .join(", ")}
            </li>
          )}
          <li>
            <strong>Table reservations:</strong>{" "}
            {r.reservations_enabled
              ? `Available for ${r.reservation_min_party_size} to ${r.reservation_max_party_size} guests (${r.reservation_requires_approval ? "requires staff approval" : "instant confirmation"}, up to ${r.reservation_advance_days} days ahead)`
              : "Not available"}
          </li>
          {r.reservations_enabled && data.seatingAreas.length > 0 && (
            <li>
              <strong>Seating areas:</strong>{" "}
              {data.seatingAreas.map((a) => `${a.name} (capacity ${a.capacity})`).join(", ")}
            </li>
          )}
          <li>
            <strong>Allergy policy:</strong> {r.allergen_policy}
          </li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="text-xl font-semibold">Menu</h2>
        {data.sections.length === 0 ? (
          <p className="text-sm text-muted-foreground">No menu items have been added yet.</p>
        ) : (
          data.sections.map((section) => (
            <div key={section.id} className="space-y-3">
              <h3 className="text-lg font-semibold">{section.name}</h3>
              <ul className="space-y-3">
                {section.items.map((item) => (
                  <li key={item.id} className="rounded-lg border p-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold">
                        {item.name}
                        {(!item.available || item.sold_out) && " (CURRENTLY SOLD OUT)"}
                      </span>
                      <span className="font-medium">{formatAud(item.price_cents)} AUD</span>
                    </div>
                    {item.description && (
                      <p className="mt-1 text-muted-foreground">{item.description}</p>
                    )}
                    {item.dietary_labels.length > 0 && (
                      <p className="mt-1 text-xs">
                        <strong>Dietary:</strong> {item.dietary_labels.join(", ")}
                      </p>
                    )}
                    {item.allergen_notes && (
                      <p className="mt-1 text-xs">
                        <strong>Allergens:</strong> {item.allergen_notes}
                      </p>
                    )}
                    {item.option_groups.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs">
                        {item.option_groups.map((group) => {
                          const min = Math.max(group.minimum_choices, group.required ? 1 : 0);
                          return (
                            <li key={group.id}>
                              <strong>
                                {group.name} (choose{" "}
                                {min === group.maximum_choices
                                  ? min
                                  : `${min}-${group.maximum_choices}`}
                                ):
                              </strong>{" "}
                              {group.options
                                .filter((o) => o.available)
                                .map((o) => {
                                  const delta = o.price_delta_cents
                                    ? ` (${o.price_delta_cents > 0 ? "+" : "-"}${formatAud(Math.abs(o.price_delta_cents))})`
                                    : "";
                                  return `${o.name}${delta}`;
                                })
                                .join(", ")}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      {faqs.length > 0 && (
        <section>
          <h2 className="text-xl font-semibold">Frequently Asked Questions</h2>
          <dl className="mt-3 space-y-3 text-sm">
            {faqs.map((faq, idx) => (
              <div key={idx}>
                <dt className="font-semibold">{faq.question}</dt>
                <dd className="text-muted-foreground">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </main>
  );
}
