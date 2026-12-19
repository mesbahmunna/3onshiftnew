import { useState, type FormEvent } from "react";
import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { ArrowRight, KeyRound, LoaderCircle, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { useRestaurant, WorkspaceError, WorkspaceLoading } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { completeTemporaryPasswordChange } from "@/lib/workspace.functions";

export const Route = createFileRoute("/_authenticated/change-password")({
  head: () => ({
    meta: [
      { title: "Set your password | 3onShift" },
      {
        name: "description",
        content: "Replace your temporary password before opening your 3onShift restaurant workspace.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ChangeTemporaryPasswordPage,
});

function ChangeTemporaryPasswordPage() {
  const { workspace, restaurant, isLoading, error, refresh } = useRestaurant();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  if (isLoading) return <WorkspaceLoading />;
  if (error) return <WorkspaceError message={error.message} />;

  if (!workspace?.mustChangePassword) {
    const dest =
      !restaurant || (restaurant.onboarding_step < 5 && !restaurant.is_live)
        ? "/onboarding"
        : "/dashboard";
    return <Navigate to={dest} replace />;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      toast.error("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await completeTemporaryPasswordChange({ data: { newPassword: password } });
      if (workspace?.accountEmail) {
        await supabase.auth.signInWithPassword({
          email: workspace.accountEmail,
          password,
        });
      }
      await refresh();
      toast.success("Your new password is saved");
      const dest =
        !restaurant || (restaurant.onboarding_step < 5 && !restaurant.is_live)
          ? "/onboarding"
          : "/dashboard";
      await navigate({ to: dest, replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update password");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    await navigate({ to: "/auth", search: { mode: "sign-in" }, replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-5">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Brand />
        </div>
        <div className="rounded-3xl border bg-card p-7 shadow-sm sm:p-9">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
            <KeyRound />
          </span>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight">Choose a new password</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {workspace.accountEmail ? (
              <>
                Signed in as <strong className="text-foreground">{workspace.accountEmail}</strong>.{" "}
              </>
            ) : null}
            For security, replace your one-time temporary password before entering your workspace.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="temp-new-password">New password</Label>
              <Input
                id="temp-new-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="temp-confirm-password">Confirm new password</Label>
              <Input
                id="temp-confirm-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            <Button type="submit" disabled={busy} className="h-11 w-full rounded-xl">
              {busy && <LoaderCircle className="animate-spin" />}
              Save password and continue <ArrowRight />
            </Button>
          </form>

          <div className="mt-6 border-t pt-4 text-center">
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <LogOut className="size-3.5" /> Sign out
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
