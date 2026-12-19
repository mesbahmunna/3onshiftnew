import { createFileRoute, Navigate, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  RestaurantProvider,
  useRestaurant,
  WorkspaceError,
  WorkspaceLoading,
} from "@/components/restaurant-provider";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth", search: { mode: "sign-in" } });
  },
  component: AuthenticatedLayout,
});

function PasswordRequirementGuard({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { workspace, isLoading, error } = useRestaurant();
  if (isLoading) return <WorkspaceLoading />;
  if (error) return <WorkspaceError message={error.message} />;
  if (workspace?.mustChangePassword && pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }
  return <>{children}</>;
}

function AuthenticatedLayout() {
  return (
    <RestaurantProvider>
      <PasswordRequirementGuard>
        <Outlet />
      </PasswordRequirementGuard>
    </RestaurantProvider>
  );
}
