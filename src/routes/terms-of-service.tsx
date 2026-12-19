import { createFileRoute } from "@tanstack/react-router";
import { LegalView } from "@/components/marketing-views/legal-view";
import { LEGAL_DOCS } from "@/lib/legal-data";
import { DEFAULT_REGION } from "@/lib/regions";

const doc = LEGAL_DOCS["terms-of-service"];

export const Route = createFileRoute("/terms-of-service")({
  head: () => ({
    meta: [
      { title: `${doc.title} | 3onShift` },
      { name: "description", content: doc.description },
      { property: "og:title", content: `${doc.title} | 3onShift` },
      { property: "og:description", content: doc.description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <LegalView slug="terms-of-service" region={DEFAULT_REGION} />,
});
