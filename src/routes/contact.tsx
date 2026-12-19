import { createFileRoute } from "@tanstack/react-router";
import { ContactView } from "@/components/marketing-views/contact-view";
import { CONTACT_TOPICS, type ContactTopic } from "@/lib/marketing-data";
import { DEFAULT_REGION, buildSeoHead, resolveRegionFromHeadMatches } from "@/lib/regions";

const VALID_TOPICS = new Set<string>(CONTACT_TOPICS.map((t) => t.value));

export const Route = createFileRoute("/contact")({
  validateSearch: (search: Record<string, unknown>): { topic?: ContactTopic | undefined } => {
    const raw = typeof search["topic"] === "string" ? search["topic"] : undefined;
    return raw && VALID_TOPICS.has(raw) ? { topic: raw as ContactTopic } : {};
  },
  head: ({ matches }) =>
    buildSeoHead({
      region: resolveRegionFromHeadMatches("au", matches),
      basePath: "/contact",
      title: "Contact Us | 3onShift",
      description:
        "Book a walkthrough, get help connecting your restaurant phone number, or ask about multi-venue onboarding with 3onShift.",
    }),
  component: ContactPage,
});

function ContactPage() {
  const { topic } = Route.useSearch();
  return <ContactView region={DEFAULT_REGION} initialTopic={topic} />;
}
