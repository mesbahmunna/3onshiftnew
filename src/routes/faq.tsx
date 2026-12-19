import { createFileRoute } from "@tanstack/react-router";
import { FaqView } from "@/components/marketing-views/faq-view";
import { DEFAULT_REGION } from "@/lib/regions";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "FAQs | 3onShift" },
      {
        name: "description",
        content:
          "Answers to 30 common questions about 3onShift AI phone ordering, website ordering, table bookings, payments, kitchen tickets, and monthly pricing.",
      },
      { property: "og:title", content: "FAQs | 3onShift" },
      {
        property: "og:description",
        content:
          "Answers to 30 common questions about 3onShift AI phone ordering, website ordering, table bookings, payments, kitchen tickets, and monthly pricing.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <FaqView region={DEFAULT_REGION} />,
});
