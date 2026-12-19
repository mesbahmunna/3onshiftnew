import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { RequireRestaurant } from "@/components/restaurant-provider";

export const Route = createFileRoute("/_authenticated/_workspace")({
  component: WorkspaceLayout,
});

function WorkspaceLayout() {
  return <RequireRestaurant><AppShell><Outlet /></AppShell></RequireRestaurant>;
}
