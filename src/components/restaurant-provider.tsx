import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import { Navigate } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { getWorkspace } from "@/lib/workspace.functions";

type Workspace = Awaited<ReturnType<typeof getWorkspace>>;
type Restaurant = Workspace["restaurants"][number] | null;

type RestaurantContextValue = {
  workspace: Workspace | undefined;
  restaurant: Restaurant;
  role: "owner" | "staff" | null;
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<unknown>;
};

const RestaurantContext = createContext<RestaurantContextValue | null>(null);

export function RestaurantProvider({ children }: { children: ReactNode }) {
  const query = useQuery({ queryKey: ["workspace"], queryFn: () => getWorkspace(), retry: 1 });
  const restaurant = query.data?.restaurants[0] ?? null;
  return (
    <RestaurantContext.Provider value={{
      workspace: query.data,
      restaurant,
      role: restaurant?.role ?? null,
      isLoading: query.isLoading,
      error: query.error,
      refresh: query.refetch,
    }}>
      {children}
    </RestaurantContext.Provider>
  );
}

export function useRestaurant() {
  const value = useContext(RestaurantContext);
  if (!value) throw new Error("useRestaurant must be used inside RestaurantProvider");
  return value;
}

export function RequireRestaurant({ children }: { children: ReactNode }) {
  const { restaurant, isLoading, error } = useRestaurant();
  if (isLoading) return <WorkspaceLoading />;
  if (error) return <WorkspaceError message={error.message} />;
  if (!restaurant) return <Navigate to="/onboarding" replace />;
  return children;
}

export function WorkspaceLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        <LoaderCircle className="mx-auto size-7 animate-spin text-primary" />
        <p className="mt-3 text-sm text-muted-foreground">Setting your table…</p>
      </div>
    </div>
  );
}

export function WorkspaceError({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm">
        <h1 className="text-2xl font-semibold">We couldn’t open your restaurant</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">{message}</p>
        <button className="mt-5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" onClick={() => window.location.reload()}>Try again</button>
      </div>
    </div>
  );
}
