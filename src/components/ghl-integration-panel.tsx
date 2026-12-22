import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Globe,
  KeyRound,
  ListChecks,
  LoaderCircle,
  RefreshCw,
  Send,
  Sparkles,
  Terminal,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AGENT_PROMPT_MAX_LENGTH } from "@/lib/agent-prompt";
import {
  buildGhlAgentSystemPrompt,
  buildGhlCurlSnippets,
  type GhlCurlActionSnippet,
} from "@/lib/ghl-curl";
import type { GhlChannel } from "@/lib/ghl-schemas";
import {
  generateGhlAgentPrompt,
  getGhlIntegration,
  rotateGhlApiKey,
  saveGhlAgentPrompt,
  saveGhlIntegrationSettings,
  testGhlOutboundWebhook,
  testGhlRestConnection,
} from "@/lib/ghl.functions";
import { DEFAULT_GHL_WIDGET_SCRIPT_URL, parseGhlWidgetInput } from "@/lib/ghl-widget";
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

function SmallCopyButton({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    toast.success(`${label} copied`);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
      {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
      {copied ? "Copied" : `Copy ${label}`}
    </Button>
  );
}

function CurlSnippetCard({ snippet }: { snippet: GhlCurlActionSnippet }) {
  return (
    <div className="space-y-2.5 rounded-xl border bg-background p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-foreground">{snippet.name}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                snippet.placement === "custom_action"
                  ? "bg-primary/10 text-primary"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {snippet.placementLabel}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{snippet.description}</p>
          <p className="text-[11px] text-muted-foreground">
            <strong className="text-foreground">Fields:</strong> {snippet.requiredFieldsNote}
          </p>
        </div>
        <SmallCopyButton label="cURL" value={snippet.curl} />
      </div>

      <pre className="overflow-x-auto rounded-lg border bg-muted/40 p-3 font-mono text-[11px] leading-relaxed text-foreground">
        {snippet.curl}
      </pre>

      <details className="rounded-lg border bg-muted/20 p-3 text-xs">
        <summary className="cursor-pointer font-medium text-foreground">
          General tab, parameter descriptions &amp; Sample Test JSON
        </summary>
        <div className="mt-3 space-y-3 border-t pt-3">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              General tab settings
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded border bg-background p-2">
                <span className="block text-[10px] text-muted-foreground">Action name</span>
                <code className="font-mono text-[11px] font-medium">{snippet.actionName}</code>
              </div>
              <div className="rounded border bg-background p-2">
                <span className="block text-[10px] text-muted-foreground">Retry on failure</span>
                <span className="text-[11px] font-medium">
                  {snippet.retryOnFailure ? "ON" : "OFF"}
                </span>
              </div>
              <div className="rounded border bg-background p-2">
                <span className="block text-[10px] text-muted-foreground">API timeout (sec)</span>
                <span className="text-[11px] font-medium">{snippet.timeoutSeconds}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border bg-background p-2">
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] text-muted-foreground">
                  When should the Custom API action take place? (Trigger condition)
                </span>
                <p className="text-[11px] text-foreground">{snippet.triggerCondition}</p>
              </div>
              <SmallCopyButton label="trigger" value={snippet.triggerCondition} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border bg-background p-2">
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] text-muted-foreground">
                  What to say before performing the action
                </span>
                <p className="text-[11px] text-foreground">{snippet.waitMessage}</p>
              </div>
              <SmallCopyButton label="phrase" value={snippet.waitMessage} />
            </div>
          </div>

          {snippet.parameters.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Connect to API → AI Field Descriptions
              </p>
              <div className="space-y-1.5">
                {snippet.parameters.map((param) => (
                  <div
                    key={param.name}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border bg-background px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-[11px] font-semibold text-foreground">
                          {param.name}
                        </code>
                        <span className="text-[10px] text-muted-foreground">
                          ({param.required ? "Required" : "Optional"})
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">{param.description}</p>
                    </div>
                    <SmallCopyButton label="desc" value={param.description} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {snippet.sampleJson && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Test &amp; deploy → Sample Request JSON Body
                </p>
                <SmallCopyButton label="Sample JSON" value={snippet.sampleJson} />
              </div>
              <pre className="overflow-x-auto rounded border bg-background p-2.5 font-mono text-[11px] text-foreground">
                {snippet.sampleJson}
              </pre>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}

export function GhlIntegrationPanel({ restaurantId }: { restaurantId: string }) {
  const queryClient = useQueryClient();
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [curlApiKey, setCurlApiKey] = useState("");
  const [curlChannel, setCurlChannel] = useState<GhlChannel>("phone");
  const [draftEnabled, setDraftEnabled] = useState<boolean | null>(null);
  const [draftWebhookUrl, setDraftWebhookUrl] = useState<string | null>(null);
  const [draftWebWidgetInput, setDraftWebWidgetInput] = useState<string | null>(null);
  const [draftLocationId, setDraftLocationId] = useState<string | null>(null);
  const [privateTokenInput, setPrivateTokenInput] = useState("");
  const [clearPrivateToken, setClearPrivateToken] = useState(false);
  const [draftAgentPrompt, setDraftAgentPrompt] = useState<string | null>(null);
  const [copiedChecklist, setCopiedChecklist] = useState(false);

  const query = useQuery({
    queryKey: ["ghl-integration", restaurantId],
    queryFn: () => getGhlIntegration({ data: { restaurantId } }),
  });

  const data = query.data;
  const enabled = draftEnabled ?? data?.enabled ?? false;
  const outboundWebhookUrl = draftWebhookUrl ?? data?.outboundWebhookUrl ?? "";
  const webWidgetInput = draftWebWidgetInput ?? data?.webWidgetId ?? "";
  const locationId = draftLocationId ?? data?.locationId ?? "";
  const agentPrompt = draftAgentPrompt ?? data?.agentPrompt ?? "";
  const agentPromptDirty = agentPrompt.trim() !== (data?.agentPrompt ?? "").trim();
  const baseWidgetScriptUrl = data?.webWidgetScriptUrl || DEFAULT_GHL_WIDGET_SCRIPT_URL;

  const parsedWidgetResult = (() => {
    try {
      return {
        parsed: parseGhlWidgetInput(webWidgetInput, baseWidgetScriptUrl),
        error: null as string | null,
      };
    } catch (err) {
      return {
        parsed: null,
        error: err instanceof Error ? err.message : "Invalid widget input",
      };
    }
  })();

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
          sendTwilioSms: false,
          webWidgetInput,
          webWidgetScriptUrl: baseWidgetScriptUrl,
          webChannelMode: "ghl",
          locationId,
          privateIntegrationToken: privateTokenInput.trim() || undefined,
          clearPrivateToken,
        },
      }),
    onSuccess: async (res) => {
      if (res.webWidgetId !== undefined) {
        setDraftWebWidgetInput(res.webWidgetId);
      }
      setPrivateTokenInput("");
      setClearPrivateToken(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["ghl-integration", restaurantId] }),
        queryClient.invalidateQueries({ queryKey: ["website-ghl-widget", restaurantId] }),
      ]);
      toast.success("GoHighLevel settings saved");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not save GHL settings"),
  });

  const rotateMutation = useMutation({
    mutationFn: () => rotateGhlApiKey({ data: { restaurantId } }),
    onSuccess: async (res) => {
      setRevealedKey(res.apiKey);
      setCurlApiKey(res.apiKey);
      setDraftEnabled(true);
      await queryClient.invalidateQueries({ queryKey: ["ghl-integration", restaurantId] });
      toast.success("New GHL API key generated — copy it now");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not generate API key"),
  });

  const testMutation = useMutation({
    mutationFn: (eventType: "ghl.test" | "order.created" | "order.paid") =>
      testGhlOutboundWebhook({ data: { restaurantId, eventType } }),
    onSuccess: async (_, eventType) => {
      await queryClient.invalidateQueries({ queryKey: ["ghl-integration", restaurantId] });
      toast.success(
        eventType === "ghl.test"
          ? "Test event delivered to GHL webhook"
          : `Sample ${eventType} delivered — pick it in GHL Mapping Reference`,
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Webhook test failed"),
  });

  const testRestMutation = useMutation({
    mutationFn: () =>
      testGhlRestConnection({
        data: {
          restaurantId,
          locationId: locationId.trim() || undefined,
          privateIntegrationToken: privateTokenInput.trim() || undefined,
        },
      }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ["ghl-integration", restaurantId] });
      toast.success(
        `GHL REST API connected (${res.recentLogCount} recent Voice AI log${res.recentLogCount === 1 ? "" : "s"} found)`,
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "GHL REST API test failed"),
  });

  const generatePromptMutation = useMutation({
    mutationFn: () => generateGhlAgentPrompt({ data: { restaurantId } }),
    onSuccess: async (res) => {
      setDraftAgentPrompt(res.prompt);
      await queryClient.invalidateQueries({ queryKey: ["ghl-integration", restaurantId] });
      toast.success("AI restaurant prompt generated and saved");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not generate AI prompt"),
  });

  const savePromptMutation = useMutation({
    mutationFn: () => saveGhlAgentPrompt({ data: { restaurantId, agentPrompt } }),
    onSuccess: async (res) => {
      setDraftAgentPrompt(res.agentPrompt);
      await queryClient.invalidateQueries({ queryKey: ["ghl-integration", restaurantId] });
      toast.success("Restaurant AI prompt notes saved");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not save AI prompt notes"),
  });

  function handleGeneratePrompt() {
    if (
      agentPrompt.trim() &&
      !window.confirm("Replace the current restaurant prompt notes with a new draft written by AI?")
    ) {
      return;
    }
    generatePromptMutation.mutate();
  }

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
  const ghlSystemPrompt = buildGhlAgentSystemPrompt({
    restaurantName: data.restaurantName,
    receptionistName: data.receptionistName,
    channel: curlChannel,
    agentPrompt,
  });
  const curlSnippets = buildGhlCurlSnippets({
    origin,
    apiKey: curlApiKey || revealedKey,
    channel: curlChannel,
    sampleDishName: data.sampleDishName,
    sampleOptionNames: data.sampleOptionNames,
  });
  const whitelabelEmbedCode = parsedWidgetResult.parsed?.widgetId
    ? `<script src="${origin}/api/public/widget/embed.js?restaurant=${encodeURIComponent(data.slug)}" async></script>`
    : "";

  function handleWidgetInputChange(nextValue: string) {
    setDraftWebWidgetInput(nextValue);
    if (!enabled) {
      try {
        const parsed = parseGhlWidgetInput(nextValue, baseWidgetScriptUrl);
        if (parsed.widgetId) setDraftEnabled(true);
      } catch {
        // Invalid draft input leaves toggle unchanged
      }
    }
  }

  const setupChecklistText = [
    `GoHighLevel Setup Checklist — ${data.restaurantName || data.slug}`,
    ``,
    `1. Knowledge Base (Web URL):`,
    `   ${kbUrl}`,
    ``,
    `2. Auth Header on all Custom Actions:`,
    `   Authorization: Bearer <your ghl_ API key>`,
    ``,
    `3. Endpoints & Channel Payload:`,
    `   - GET  ${origin}/api/public/ghl/context`,
    `   - POST ${origin}/api/public/ghl/availability`,
    `   - POST ${origin}/api/public/ghl/order        (include "channel": "phone" | "web_call" | "web_chat")`,
    `   - POST ${origin}/api/public/ghl/reservation  (include "channel": "phone" | "web_call" | "web_chat")`,
    `   - POST ${origin}/api/public/ghl/callback     (include "channel": "phone" | "web_call" | "web_chat")`,
    `   - POST ${origin}/api/public/ghl/call-log     (include "channel": "phone" | "web_call" | "web_chat")`,
    ``,
    `4. Website Chat & Voice Widget:`,
    `   GHL Sub-Account -> Sites -> Chat Widget -> Live Chat / Voice AI -> copy <script> tag and paste into 3onShift.`,
    `   Channel rule: Voice AI Phone sets "channel":"phone", Voice AI Web sets "channel":"web_call", Conversation AI Chat sets "channel":"web_chat".`,
    ``,
    `5. SMS Checkout Links:`,
    `   Use GHL Workflow triggered on order.created (or payment_url returned by /order) to text Stripe /pay/<token>.`,
  ].join("\n");

  async function copyChecklist() {
    await navigator.clipboard.writeText(setupChecklistText);
    setCopiedChecklist(true);
    toast.success("GoHighLevel setup checklist copied");
    setTimeout(() => setCopiedChecklist(false), 1800);
  }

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
          <CopyField label="Callback Action (POST)" value={`${origin}/api/public/ghl/callback`} />
          <CopyField
            label="Post-Call Log Webhook (POST)"
            value={`${origin}/api/public/ghl/call-log`}
          />
        </div>
      </div>

      <div className="space-y-4 border-t pt-5">
        <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
          <div className="flex items-center gap-2">
            <Globe className="size-4 text-primary" />
            <p className="text-sm font-semibold">GoHighLevel Web Chat &amp; Voice Widget</p>
          </div>
          <p className="text-xs text-muted-foreground">
            Serves GHL Conversation AI &amp; Voice AI on the restaurant&apos;s site and /widget/
            {data.slug}.
          </p>

          <div className="space-y-1.5">
            <Label htmlFor={`ghl-widget-input-${restaurantId}`}>
              GHL Chat &amp; Voice Widget ID or &lt;script&gt; Snippet
            </Label>
            <Textarea
              id={`ghl-widget-input-${restaurantId}`}
              rows={3}
              placeholder='Paste either your widget ID (e.g. 67f8aa112233445566778899) or the full <script src="https://widgets.leadconnectorhq.com/loader.js" ... data-widget-id="..."></script> from GHL Sites -> Chat Widget'
              value={webWidgetInput}
              onChange={(e) => handleWidgetInputChange(e.target.value)}
              className="font-mono text-xs"
            />
            {parsedWidgetResult.error ? (
              <p className="text-xs text-destructive">{parsedWidgetResult.error}</p>
            ) : parsedWidgetResult.parsed?.widgetId ? (
              <p className="text-xs text-muted-foreground">
                Detected Widget ID:{" "}
                <span className="font-mono font-medium text-foreground">
                  {parsedWidgetResult.parsed.widgetId}
                </span>{" "}
                ({parsedWidgetResult.parsed.scriptUrl})
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Leave blank until you copy your widget from GHL Sub-Account → Sites → Chat Widget.
                Restaurant owners cannot see the website widget embed code until a widget ID is
                saved here.
              </p>
            )}
          </div>

          {whitelabelEmbedCode && (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">
                Whitelabel Restaurant Embed Snippet (admin-only — also available in the Website tab)
              </Label>
              <pre className="overflow-x-auto rounded-lg border bg-background p-3 font-mono text-xs">
                {whitelabelEmbedCode}
              </pre>
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold">
                <KeyRound className="size-4 text-primary" />
                GHL REST API Sync (Call Recordings &amp; Chat Transcripts)
              </p>
              <p className="text-xs text-muted-foreground">
                Admin-only sub-account credentials used to fetch Voice AI logs, download{" "}
                <code className="rounded bg-muted px-1">.wav</code> call recordings into private
                3onShift storage, and pull Conversation AI chat transcripts. Never shown to
                restaurant staff.
              </p>
            </div>
            {data.hasPrivateToken && !clearPrivateToken && (
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                Token saved ({data.privateTokenPrefix})
              </span>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`ghl-location-${restaurantId}`}>GHL Sub-Account Location ID</Label>
              <Input
                id={`ghl-location-${restaurantId}`}
                placeholder="e.g. ve9EPM428h8vShlRW1KT"
                value={locationId}
                onChange={(e) => setDraftLocationId(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`ghl-pit-${restaurantId}`}>GHL Private Integration Token</Label>
              <Input
                id={`ghl-pit-${restaurantId}`}
                type="password"
                autoComplete="new-password"
                placeholder={
                  data.hasPrivateToken && !clearPrivateToken
                    ? `Saved (${data.privateTokenPrefix}) — leave blank to keep`
                    : "pit-..."
                }
                value={privateTokenInput}
                onChange={(e) => {
                  setPrivateTokenInput(e.target.value);
                  if (e.target.value) setClearPrivateToken(false);
                }}
              />
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            In GHL Sub-Account → <strong>Settings → Private Integrations</strong>, create a token
            with scopes:{" "}
            <code className="rounded bg-muted px-1">voice-ai-agent-goals.readonly</code>,{" "}
            <code className="rounded bg-muted px-1">voice-ai-agents.readonly</code>,{" "}
            <code className="rounded bg-muted px-1">conversations.readonly</code>, and{" "}
            <code className="rounded bg-muted px-1">conversations/message.readonly</code>.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={
                testRestMutation.isPending ||
                !locationId.trim() ||
                (!privateTokenInput.trim() && (!data.hasPrivateToken || clearPrivateToken))
              }
              onClick={() => testRestMutation.mutate()}
            >
              {testRestMutation.isPending ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              Test GHL REST API
            </Button>
            {data.hasPrivateToken && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setClearPrivateToken((prev) => !prev);
                  if (!clearPrivateToken) setPrivateTokenInput("");
                }}
              >
                {clearPrivateToken ? "Undo remove saved token" : "Remove saved token"}
              </Button>
            )}
          </div>
        </div>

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
            3onShift sends signed JSON events (
            <code className="rounded bg-muted px-1">order.created</code>,{" "}
            <code className="rounded bg-muted px-1">order.paid</code>,{" "}
            <code className="rounded bg-muted px-1">order.refunded</code>,{" "}
            <code className="rounded bg-muted px-1">order.status_changed</code>,{" "}
            <code className="rounded bg-muted px-1">reservation.created</code>) including{" "}
            <code className="rounded bg-muted px-1">data.payment_url</code>,{" "}
            <code className="rounded bg-muted px-1">data.customer_phone</code> (E.164), and{" "}
            <code className="rounded bg-muted px-1">data.sms_text</code> (on both{" "}
            <code className="rounded bg-muted px-1">order.created</code> and{" "}
            <code className="rounded bg-muted px-1">order.paid</code>). In GHL Workflow:{" "}
            <strong>If/Else</strong>{" "}
            <code className="rounded bg-muted px-1">{"{{inboundWebhookRequest.event}}"}</code>{" "}
            <code className="rounded bg-muted px-1">Is</code>{" "}
            <code className="rounded bg-muted px-1">order.created</code> (or add a 2nd branch for{" "}
            <code className="rounded bg-muted px-1">order.paid</code>) →{" "}
            <strong>Create/Update Contact</strong> (Phone ={" "}
            <code className="rounded bg-muted px-1">
              {"{{inboundWebhookRequest.data.customer_phone}}"}
            </code>
            , Full Name ={" "}
            <code className="rounded bg-muted px-1">
              {"{{inboundWebhookRequest.data.customer_name}}"}
            </code>
            ) → <strong>Send SMS</strong> (Message ={" "}
            <code className="rounded bg-muted px-1">
              {"{{inboundWebhookRequest.data.sms_text}}"}
            </code>
            ).
          </p>
        </div>

        {(data.lastInboundAt ||
          data.lastOutboundAt ||
          data.lastOutboundError ||
          data.lastSyncAt ||
          data.lastSyncError) && (
          <div className="rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
            {data.lastInboundAt && (
              <p>Last GHL inbound call/action: {new Date(data.lastInboundAt).toLocaleString()}</p>
            )}
            {data.lastSyncAt && (
              <p>Last GHL REST recording/chat sync: {new Date(data.lastSyncAt).toLocaleString()}</p>
            )}
            {data.lastSyncError && (
              <p className="text-destructive">Last REST sync error: {data.lastSyncError}</p>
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
            disabled={saveMutation.isPending || Boolean(parsedWidgetResult.error)}
            onClick={() => saveMutation.mutate()}
          >
            {saveMutation.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
            Save GHL settings
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={testMutation.isPending || !outboundWebhookUrl.trim()}
            onClick={() => testMutation.mutate("ghl.test")}
          >
            {testMutation.isPending ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
            Send test event
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={testMutation.isPending || !outboundWebhookUrl.trim()}
            onClick={() => testMutation.mutate("order.created")}
          >
            {testMutation.isPending ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
            Send order.created sample
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={testMutation.isPending || !outboundWebhookUrl.trim()}
            onClick={() => testMutation.mutate("order.paid")}
          >
            {testMutation.isPending ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
            Send order.paid sample
          </Button>
        </div>

        <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ListChecks className="size-4 text-primary" />
              GHL Sub-Account Setup Checklist (Phone, Web Call &amp; Web Chat)
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => void copyChecklist()}>
              {copiedChecklist ? (
                <Check className="size-3.5 text-primary" />
              ) : (
                <Copy className="size-3.5" />
              )}
              {copiedChecklist ? "Copied checklist" : "Copy checklist"}
            </Button>
          </div>
          <ol className="list-decimal space-y-1.5 pl-4 text-xs text-muted-foreground">
            <li>
              <strong className="text-foreground">Knowledge Base:</strong> Add{" "}
              <code className="rounded bg-background px-1 py-0.5">{kbUrl}</code> under AI Agents →
              Knowledge Base → Web URL.
            </li>
            <li>
              <strong className="text-foreground">Voice AI (Phone &amp; Web Call):</strong> Attach
              Custom Actions above with{" "}
              <code className="rounded bg-background px-1 py-0.5">"channel": "phone"</code> (or{" "}
              <code className="rounded bg-background px-1 py-0.5">"web_call"</code>).
            </li>
            <li>
              <strong className="text-foreground">Conversation AI (Web Chat):</strong> Enable
              Conversation AI on your Chat Widget using the same Knowledge Base + Custom Actions
              passing{" "}
              <code className="rounded bg-background px-1 py-0.5">"channel": "web_chat"</code>.
            </li>
            <li>
              <strong className="text-foreground">Chat &amp; Voice Widget:</strong> Copy your{" "}
              <code className="rounded bg-background px-1 py-0.5">&lt;script&gt;</code> snippet from
              Sites → Chat Widget and save it above.
            </li>
          </ol>
        </div>

        <div className="space-y-4 rounded-xl border bg-muted/20 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="size-4 text-primary" />
                GHL AI Agent Prompt (Voice AI &amp; Conversation AI)
              </p>
              <p className="text-xs text-muted-foreground">
                Generate menu &amp; tone notes for this restaurant, then copy the complete system
                prompt into GHL <strong>Voice AI → Agent Goals / Prompt</strong> or{" "}
                <strong>Conversation AI → Agent Instructions</strong>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={generatePromptMutation.isPending}
                onClick={handleGeneratePrompt}
              >
                {generatePromptMutation.isPending ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                {generatePromptMutation.isPending ? "Generating…" : "Generate with AI"}
              </Button>
              <SmallCopyButton label="GHL Prompt" value={ghlSystemPrompt} />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium">
              Target AI Channel (updates Prompt &amp; cURL below)
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "phone", label: "Phone (phone)" },
                  { id: "web_call", label: "Web Call (web_call)" },
                  { id: "web_chat", label: "Web Chat (web_chat)" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCurlChannel(opt.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    curlChannel === opt.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`ghl-agent-notes-${restaurantId}`} className="text-xs font-medium">
                  Restaurant Menu &amp; Tone Notes (synced with Settings &amp; AI training)
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  {agentPrompt.length}/{AGENT_PROMPT_MAX_LENGTH}
                </span>
              </div>
              <Textarea
                id={`ghl-agent-notes-${restaurantId}`}
                rows={10}
                maxLength={AGENT_PROMPT_MAX_LENGTH}
                disabled={generatePromptMutation.isPending}
                value={agentPrompt}
                onChange={(e) => setDraftAgentPrompt(e.target.value)}
                placeholder="Click 'Generate with AI' to study this restaurant's menu and hours, or write custom guidance here."
                className="bg-background text-xs"
              />
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">
                  Generate with AI automatically saves notes here.
                </p>
                {agentPromptDirty && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={savePromptMutation.isPending}
                    onClick={() => savePromptMutation.mutate()}
                  >
                    {savePromptMutation.isPending ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : null}
                    Save notes
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`ghl-full-prompt-${restaurantId}`} className="text-xs font-medium">
                Ready-to-Paste GHL Prompt ({curlChannel})
              </Label>
              <Textarea
                id={`ghl-full-prompt-${restaurantId}`}
                readOnly
                rows={10}
                value={ghlSystemPrompt}
                className="bg-background font-mono text-[11px]"
              />
              <p className="text-[11px] text-muted-foreground">
                Includes channel rules, read-back confirmation, payment link handling, allergy
                callback rules, and your restaurant notes above.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4 rounded-xl border bg-muted/20 p-4">
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Terminal className="size-4 text-primary" />
              GHL Import cURL Snippets &amp; 4-Tab Custom Action Guide
            </p>
            <p className="text-xs text-muted-foreground">
              In GHL Voice AI → <strong>Custom action</strong>, open{" "}
              <strong>Connect to API → Import cURL</strong> and paste actions 1–5 below one by one.
              Because GHL clears non-auth tabs on import, always re-paste your{" "}
              <code className="rounded bg-background px-1">ghl_...</code> key in the{" "}
              <strong>Authentication → Bearer Token</strong> tab afterward, copy the General tab
              values + AI field descriptions inside each card, then paste the{" "}
              <strong>Sample Request JSON Body</strong> in <strong>Test &amp; deploy</strong> to
              test with HTTP <code className="rounded bg-background px-1">200</code>.
            </p>
            {(!data.hasOpeningHours || !data.sampleDishName) && (
              <p className="mt-1 rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-xs text-foreground">
                Before testing <code>create_order</code> or <code>create_reservation</code>:{" "}
                {!data.hasOpeningHours && "save Opening hours in Details & hours. "}
                {!data.sampleDishName && "add at least one dish in Menu."}
              </p>
            )}
          </div>

          <div className="grid gap-3 rounded-xl border bg-background p-3 sm:grid-cols-[1fr_auto]">
            <div className="space-y-1.5">
              <Label htmlFor={`ghl-curl-key-${restaurantId}`} className="text-xs font-medium">
                Insert API key into cURL blocks (local preview only — never saved)
              </Label>
              <Input
                id={`ghl-curl-key-${restaurantId}`}
                placeholder="Paste your ghl_... token to prefill all cURL snippets below"
                value={curlApiKey}
                onChange={(e) => setCurlApiKey(e.target.value)}
                className="font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Target AI Channel</Label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "phone", label: "Phone (phone)" },
                    { id: "web_call", label: "Web Call (web_call)" },
                    { id: "web_chat", label: "Web Chat (web_chat)" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCurlChannel(opt.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      curlChannel === opt.id
                        ? "border-primary bg-primary/10 text-primary"
                        : "bg-muted/30 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {curlSnippets.map((snippet) => (
              <CurlSnippetCard key={snippet.id} snippet={snippet} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
