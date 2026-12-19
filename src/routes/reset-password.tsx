import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { KeyRound, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { clearRecoveredPasswordRequirement } from "@/lib/workspace.functions";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Reset your password | 3onShift" },
    { name: "description", content: "Choose a new password for your 3onShift restaurant account." },
    { property: "og:title", content: "Reset your 3onShift password" },
    { property: "og:description", content: "Securely choose a new restaurant account password." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [validRecovery, setValidRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    setValidRecovery(hash.get("type") === "recovery");
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setBusy(false);
      toast.error(error.message);
      return;
    }
    try {
      await clearRecoveredPasswordRequirement();
    } catch {
      // Non-fatal if user had no temporary requirement row.
    }
    setBusy(false);
    toast.success("Password updated");
    await navigate({ to: "/onboarding", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-5">
      <div className="w-full max-w-md">
        <div className="mb-10 text-center"><Brand /></div>
        <div className="rounded-3xl border bg-card p-7 shadow-sm sm:p-9">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><KeyRound /></span>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight">Choose a new password</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Use at least 8 characters. This link is only for your account recovery.</p>
          {validRecovery ? <form onSubmit={submit} className="mt-7 space-y-4"><div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 rounded-xl" /></div><Button className="h-11 w-full rounded-xl" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Update password</Button></form> : <div className="mt-6 rounded-xl bg-muted p-4 text-sm leading-6 text-muted-foreground">Open this page from the password reset link in your email. <Link to="/auth" search={{ mode: "sign-in" }} className="font-semibold text-primary">Request a new link</Link></div>}
        </div>
      </div>
    </main>
  );
}
