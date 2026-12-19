import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Store } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { getAdminAccess } from "@/lib/admin.functions";

export const Route = createFileRoute("/auth")({
  validateSearch: () => ({
    mode: "sign-in" as const,
  }),
  head: () => ({
    meta: [
      { title: "Sign in to your restaurant account | 3onShift" },
      { name: "description", content: "Sign in to your 3onShift restaurant workspace." },
      { property: "og:title", content: "Your 3onShift restaurant workspace" },
      {
        property: "og:description",
        content: "Sign in to manage your AI receptionist, menu, orders and reservations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const navigatingRef = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const userQuery = useQuery({
    queryKey: ["auth-user"],
    queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null,
  });

  useEffect(() => {
    if (!userQuery.data || navigatingRef.current) return;
    let active = true;
    navigatingRef.current = true;
    void getAdminAccess()
      .then((access) => {
        queryClient.setQueryData(["admin-access"], access);
        if (active) void navigate({ to: access.level ? "/platform" : "/onboarding", replace: true });
      })
      .catch(() => {
        if (active) void navigate({ to: "/onboarding", replace: true });
      });
    return () => {
      active = false;
    };
  }, [navigate, queryClient, userQuery.data]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (forgotMode) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("Password reset email sent", {
          description: "Check your inbox for a secure reset link.",
        });
        setForgotMode(false);
      } else {
        navigatingRef.current = true;
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data.user) {
          queryClient.setQueryData(["auth-user"], data.user);
        }
        const access = await getAdminAccess().catch(() => ({ level: null }));
        queryClient.setQueryData(["admin-access"], access);
        await navigate({ to: access.level ? "/platform" : "/onboarding", replace: true });
      }
    } catch (error) {
      navigatingRef.current = false;
      toast.error(
        error instanceof Error ? error.message : "Please check your details and try again",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.02fr_0.98fr]">
      <section className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 dot-grid opacity-20" />
        <div className="relative">
          <Brand inverse />
        </div>
        <div className="relative max-w-xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.2em] text-sidebar-foreground/60">
            Your front of house, always on
          </p>
          <h1 className="text-balance text-5xl font-semibold leading-[1.08] tracking-[-0.6px]">
            More time for hospitality.
            <br />
            <em className="font-medium text-primary">Less time on hold.</em>
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-sidebar-foreground/65">
            Set up your menu, service rules and greeting. 3onShift handles the phone while your team
            looks after the room.
          </p>
          <div className="mt-10 grid gap-3 text-sm text-sidebar-foreground/85">
            {[
              "Pickup and delivery orders",
              "Table reservations",
              "Answers from your own menu",
            ].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <span className="flex size-5 items-center justify-center rounded-full bg-sidebar-accent">
                  <Check className="size-3" />
                </span>
                {item}
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-sidebar-foreground/40">
          Made for restaurants · Accounts created by 3onShift
        </p>
      </section>
      <main className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-10 flex items-center justify-between lg:justify-end">
            <div className="lg:hidden">
              <Brand />
            </div>
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> Back to website
            </Link>
          </div>
          <div className="mb-8">
            <span className="mb-5 flex size-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
              <Store className="size-5" />
            </span>
            <h2 className="text-3xl font-semibold tracking-[-0.6px]">
              {forgotMode ? "Reset your password" : "Welcome back"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {forgotMode
                ? "Enter your account email and we’ll send a reset link."
                : "Sign in with the email and password provided by 3onShift."}
            </p>
          </div>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Work email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@restaurant.com.au"
                required
                autoComplete="email"
                className="h-11 rounded-xl bg-card"
              />
            </div>
            {!forgotMode && (
              <div className="space-y-2">
                <div className="flex justify-between">
                  <Label htmlFor="password">Password</Label>
                  <button
                    type="button"
                    onClick={() => setForgotMode(true)}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="current-password"
                  placeholder="At least 8 characters"
                  className="h-11 rounded-xl bg-card"
                />
              </div>
            )}
            <Button
              type="submit"
              className="h-11 w-full rounded-xl"
              disabled={busy || userQuery.isLoading}
            >
              {busy && <LoaderCircle className="animate-spin" />}
              {forgotMode ? "Send reset link" : "Sign in"}
              <ArrowRight />
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {forgotMode ? (
              <button
                type="button"
                className="font-medium text-primary"
                onClick={() => setForgotMode(false)}
              >
                Back to sign in
              </button>
            ) : (
              <>
                Need a 3onShift account for your venue?{" "}
                <Link to="/contact" className="font-semibold text-primary hover:underline">
                  Contact us
                </Link>
              </>
            )}
          </p>
        </div>
      </main>
    </div>
  );
}
