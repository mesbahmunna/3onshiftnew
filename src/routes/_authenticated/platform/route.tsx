import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, LoaderCircle, ShieldAlert } from "lucide-react";
import { AdminShell } from "@/components/admin-dashboard/admin-shell";
import { Button } from "@/components/ui/button";
import { getAdminAccess } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/platform")({
  head: () => ({
    meta: [{ title: "Platform Admin | 3onShift" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const adminQuery = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => getAdminAccess(),
    staleTime: 60_000,
    retry: false,
  });

  if (adminQuery.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <LoaderCircle className="size-7 animate-spin text-primary" />
      </main>
    );
  }

  const level = adminQuery.data?.level ?? null;
  if (adminQuery.error || !level) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-3xl border bg-card p-8 text-center shadow-sm">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <ShieldAlert />
          </span>
          <h1 className="mt-4 text-2xl font-semibold">Platform admin access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account is not a 3onShift admin.
          </p>
          <Button asChild className="mt-6 rounded-xl">
            <Link to="/dashboard">
              <ArrowLeft /> Back to dashboard
            </Link>
          </Button>
        </div>
      </main>
    );
  }

  return (
    <AdminShell level={level}>
      <Outlet />
    </AdminShell>
  );
}
