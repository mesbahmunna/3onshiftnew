import { createFileRoute } from "@tanstack/react-router";
import { PageHeading } from "@/components/app-shell";
import { MenuManager } from "@/components/menu-manager";

export const Route = createFileRoute("/_authenticated/_workspace/menu")({
  head: () => ({ meta: [
    { title: "Menu management | 3onShift" },
    { name: "description", content: "Edit your restaurant menu, prices, availability, dietary labels, sizes and extras." },
    { property: "og:title", content: "Restaurant menu management | 3onShift" },
    { property: "og:description", content: "Keep the menu your AI receptionist uses accurate and up to date." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: MenuPage,
});

function MenuPage() {
  return <><PageHeading eyebrow="Your source of truth" title="Menu" description="Add dishes, set prices and mark items sold out. Saved changes are used on future calls." /><MenuManager /></>;
}
