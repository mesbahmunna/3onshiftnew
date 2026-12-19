import { createFileRoute } from "@tanstack/react-router";
import { ContactView } from "@/components/marketing-views/contact-view";
import { CONTACT_TOPICS, type ContactTopic } from "@/lib/marketing-data";
import { buildSeoHead, getRegionByCode, resolveRegionFromHeadMatches } from "@/lib/regions";

const VALID_TOPICS = new Set<string>(CONTACT_TOPICS.map((t) => t.value));

export const Route = createFileRoute("/$country/contact")({
  validateSearch: (search: Record<string, unknown>): { topic?: ContactTopic | undefined } => {
    const raw = typeof search["topic"] === "string" ? search["topic"] : undefined;
    return raw && VALID_TOPICS.has(raw) ? { topic: raw as ContactTopic } : {};
  },
  head: ({ params, matches }) => {
    const region = resolveRegionFromHeadMatches(params.country, matches);
    return buildSeoHead({
      region,
      basePath: "/contact",
      title: `Contact Us | 3onShift ${region.name}`,
      description: `Book a walkthrough, get help connecting your ${region.countryAdjective} restaurant phone number, or ask about multi-venue onboarding with 3onShift.`,
    });
  },
  component: CountryContactPage,
});

function CountryContactPage() {
  const { country } = Route.useParams();
  const { topic } = Route.useSearch();
  return <ContactView region={getRegionByCode(country)} initialTopic={topic} />;
}
