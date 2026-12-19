import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, LoaderCircle, RefreshCw, Send, Webhook } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  getGhlIntegration,
  rotateGhlApiKey,
  saveGhlIntegrationSettings,
  testGhlOutboundWebhook,
} from "@/lib/ghl.functions";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    toast.success(`${label} copied`);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      <div className="flex gap-2">
        <Input readOnly value={value} className="font-mono text-xs" />
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
          {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
          Copy
        </Button>
      </div>
    </div>
  );
}

export function GhlIntegrationPanel({ restaurantId }: { restaurantId: string }) {
  const queryClient = useQueryClient();
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [draftEnabled, setDraftEnabled] = useState<boolean | null>(null);
  const [draftWebhookUrl, setDraftWebhookUrl] = useState<string | null>(null);
  const [draftSendTwilioSms, setDraftSendTwilioSms] = useState<boolean | null>(null);

  const query = useQuery({
    queryKey: ["ghl-integration", restaurantId],
    queryFn: () => getGhlIntegration({ data: { restaurantId } }),
  });

  const data = query.data;
  const enabled = draftEnabled ?? data?.enabled ?? false;
  const outboundWebhookUrl = draftWebhookUrl ?? data?.outboundWebhookUrl ?? "";
  const sendTwilioSms = draftSendTwilioSms ?? data?.sendTwilioSms ?? false;

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : PHONE_PUBLIC_ORIGIN;

  const saveMutation = useMutation({
    mutationFn: () =>
      saveGhlIntegrationSettings({
        data: {
          restaurantId,
          enabled,
          outboundWebhookUrl,
          sendTwilioSms,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["ghl-integration", restaurantId] });
      toast.success("GoHighLevel settings saved");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save GHL settings"),
  });

  const rotateMutation = useMutation({
    mutationFn: () => rotateGhlApiKey({ data: { restaurantId } }),
    onSuccess: async (res) => {
      setRevealedKey(res.apiKey);
      setDraftEnabled(true);
      await queryClient.invalidateQueries({ queryKey: ["ghl-integration", restaurantId] });
      toast.success("New GHL API key generated — copy it now");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not generate API key"),
  });

  const testMutation = useMutation({
    mutationFn: () => testGhlOutboundWebhook({ data: { restaurantId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["ghl-integration", restaurantId] });
      toast.success("Test event delivered to GHL webhook");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Webhook test failed"),
  });

  if (query.isLoading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" />
        Loading GoHighLevel integration…
      </div>
    );
  }

  if (query.error || !data) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
        {query.error instanceof Error ? query.error.message : "Could not load GHL settings"}
      </div>
    );
  }

  const kbUrl = `${origin}/kb/${data.slug}`;

  return (
    <section className="space-y-6 rounded-2xl border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <Webhook className="size-4 text-primary" /> GoHighLevel (GHL) Voice AI &amp; Sub-Account
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect this restaurant&apos;s GHL Voice AI agent and sub-account workflows using a
            dedicated per-restaurant API key and live Knowledge Base URL.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor={`ghl-enabled-${restaurantId}`} className="text-xs font-medium">
            {enabled ? "Enabled" : "Disabled"}
          </Label>
          <Switch
            id={`ghl-enabled-${restaurantId}`}
            checked={enabled}
            onCheckedChange={(checked) => setDraftEnabled(checked)}
          />
        </div>
      </div>

      <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="size-4 text-primary" /> Sub-Account API Key
            </p>
            <p className="text-xs text-muted-foreground">
              {data.hasApiKey
                ? `Active key: ${data.apiKeyPrefix}`
                : "No API key generated yet. Generate one to authenticate GHL Custom Actions."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={rotateMutation.isPending}
            onClick={() => rotateMutation.mutate()}
          >
            {rotateMutation.isPending ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            {data.hasApiKey ? "Rotate API key" : "Generate API key"}
          </Button>
        </div>

        {revealedKey && (
          <div className="rounded-lg border border-primary/40 bg-primary/5 p-3">
            <p className="mb-2 text-xs font-medium text-primary">
              Copy this key now — for security, it will not be shown again in full.
            </p>
            <CopyField label="Authorization Bearer Token" value={revealedKey} />
          </div>
        )}
      </div>

      <div className="space-y-4">
        <CopyField label="GHL Knowledge Base Web URL (live menu, hours & FAQs)" value={kbUrl} />

        <div className="grid gap-3 sm:grid-cols-2">
          <CopyField label="Context Action (GET)" value={`${origin}/api/public/ghl/context`} />
          <CopyField
            label="Availability Action (POST)"
            value={`${origin}/api/public/ghl/availability`}
          />
          <CopyField label="Create Order Action (POST)" value={`${origin}/api/public/ghl/order`} />
          <CopyField
            label="Create Reservation Action (POST)"
            value={`${origin}/api/public/ghl/reservation`}
          />
          <CopyField
            label="Callback Action (POST)"
            value={`${origin}/api/public/ghl/callback`}
          />
          <CopyField
            label="Post-Call Log Webhook (POST)"
            value={`${origin}/api/public/ghl/call-log`}
          />
        </div>
      </div>

      <div className="space-y-4 border-t pt-5">
        <div className="space-y-1.5">
          <Label htmlFor={`ghl-webhook-${restaurantId}`}>
            GHL Sub-Account Inbound Webhook URL (3onShift → GHL)
          </Label>
          <Input
            id={`ghl-webhook-${restaurantId}`}
            type="url"
            placeholder="https://services.leadconnectorhq.com/hooks/..."
            value={outboundWebhookUrl}
            onChange={(e) => setDraftWebhookUrl(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Optional: 3onShift sends signed JSON events (`order.created`, `order.paid`,
            `order.refunded`, `order.status_changed`, `reservation.created`,
            `reservation.status_changed`) to this GHL workflow trigger.
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border p-3.5 text-sm">
          <div>
            <Label htmlFor={`ghl-twilio-sms-${restaurantId}`}>
              Also send 3onShift Twilio SMS for GHL orders
            </Label>
            <p className="text-xs text-muted-foreground">
              Keep off when your GHL sub-account texts the returned `payment_url` to customers.
            </p>
          </div>
          <Switch
            id={`ghl-twilio-sms-${restaurantId}`}
            checked={sendTwilioSms}
            onCheckedChange={(checked) => setDraftSendTwilioSms(checked)}
          />
        </div>

        {(data.lastInboundAt || data.lastOutboundAt || data.lastOutboundError) && (
          <div className="rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
            {data.lastInboundAt && (
              <p>Last GHL inbound call/action: {new Date(data.lastInboundAt).toLocaleString()}</p>
            )}
            {data.lastOutboundAt && (
              <p>Last outbound webhook: {new Date(data.lastOutboundAt).toLocaleString()}</p>
            )}
            {data.lastOutboundError && (
              <p className="text-destructive">Last outbound error: {data.lastOutboundError}</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            {saveMutation.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
            Save GHL settings
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={testMutation.isPending || !outboundWebhookUrl.trim()}
            onClick={() => testMutation.mutate()}
          >
            {testMutation.isPending ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
            Send test event
          </Button>
        </div>
      </div>
    </section>
  );
}
