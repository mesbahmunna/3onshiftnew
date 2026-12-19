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
    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData.session;
    const sessionFresh =
      Boolean(session?.user) &&
      (!session?.expires_at || session.expires_at * 1000 > Date.now() + 5000);
    if (sessionFresh) return;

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
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname.startsWith("/platform")) {
    return <Outlet />;
  }
  return (
    <RestaurantProvider>
      <PasswordRequirementGuard>
        <Outlet />
      </PasswordRequirementGuard>
    </RestaurantProvider>
  );
}
