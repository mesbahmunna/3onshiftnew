import { createFileRoute } from "@tanstack/react-router";
import { getPublicWidgetRestaurant } from "@/lib/widget.server";
import { normaliseHexColor } from "@/lib/widget-theme";

export const Route = createFileRoute("/api/public/widget/info")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const slug = new URL(request.url).searchParams.get("slug")?.trim() ?? "";
          if (!slug) {
            return Response.json({ error: "Missing restaurant slug" }, { status: 400 });
          }
          const restaurant = await getPublicWidgetRestaurant(slug);
          if (!restaurant) {
            return Response.json({ error: "Restaurant not found" }, { status: 404 });
          }
          return Response.json({
            name: restaurant.name,
            slug: restaurant.slug,
            aiPaused: restaurant.ai_paused,
            receptionistName: restaurant.receptionist_name,
            greeting: restaurant.greetingText,
            cuisineType: restaurant.cuisine_type,
            suburb: restaurant.suburb,
            state: restaurant.state,
            timezone: restaurant.timezone,
            languageLabel: restaurant.languageLabel,
            widgetAllowed: restaurant.widgetAllowed,
            ghlWebWidget: restaurant.ghlWebWidget,
            reservationsEnabled: restaurant.reservations_enabled,
            maxPartySize: restaurant.reservation_max_party_size,
            minPartySize: restaurant.reservation_min_party_size,
            requiresApproval: restaurant.reservation_requires_approval,
            guestEmailRequired: restaurant.reservation_guest_email_required,
            customQuestion: restaurant.reservation_custom_question,
            questionRequired: restaurant.reservation_question_required,
            seatingAreas: restaurant.seatingAreas,
            specialDates: restaurant.specialDates,
            advanceDays: restaurant.reservation_advance_days,
            closedDays: restaurant.closedDays,
            bookingColor: normaliseHexColor(restaurant.reservation_color, "#0d1424"),
          });
        } catch (error) {
          return Response.json(
            {
              error:
                error instanceof Error ? error.message : "Could not load assistant configuration",
            },
            { status: 500 },
          );
        }
      },
    },
  },
});
