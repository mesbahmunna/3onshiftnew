import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, LoaderCircle, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ADMIN_LEVEL_LABELS, adminCan } from "@/lib/admin";
import { getAdminAccess } from "@/lib/admin.functions";
import {
  getPlatformSettings,
  runConnectionTests,
  savePlatformSettings,
  saveSharedAiInstructions,
} from "@/lib/admin-settings.functions";
import { formatDateTime } from "@/lib/format";

type Settings = Awaited<ReturnType<typeof getPlatformSettings>>;

const CONNECTIONS: { key: string; label: string }[] = [
  { key: "stripe_test", label: "Stripe test account" },
  { key: "stripe_live", label: "Stripe live account" },
];

/** Owner banner, starting values for new restaurants, connection tests and the admin list. */
export function PlatformSettingsPanel() {
  const settings = useQuery({
    queryKey: ["platform-settings"],
    queryFn: () => getPlatformSettings(),
  });
  const access = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => getAdminAccess(),
    staleTime: 60_000,
  });
  if (settings.isLoading) return <LoaderCircle className="size-6 animate-spin text-primary" />;
  if (settings.error || !settings.data) {
    return (
      <p className="rounded-2xl border bg-card p-6 text-sm text-destructive">
        Platform settings could not be loaded.
      </p>
    );
  }
  const canEdit = adminCan(access.data?.level ?? "support", "platform_settings");
  return (
    <>
      <SharedAiInstructions
        key={settings.data.sharedInstructions}
        instructions={settings.data.sharedInstructions}
        canEdit={canEdit}
      />
      <SettingsForm
        key={JSON.stringify(settings.data)}
        settings={settings.data}
        canEdit={canEdit}
      />
      <ConnectionTests checks={settings.data.connectionChecks} />
      <section className="rounded-2xl border bg-card p-6 text-sm">
        <h2 className="text-base font-semibold">Admins</h2>
        <ul className="mt-3 divide-y">
          {settings.data.admins.map((admin) => (
            <li
              key={admin.id}
              className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1fr)]"
            >
              <span className="truncate font-medium">{admin.email}</span>
              <span>{ADMIN_LEVEL_LABELS[admin.level]}</span>
              <span className="text-xs text-muted-foreground">
                {admin.lastChangeAt
                  ? `Last change ${formatDateTime(admin.lastChangeAt)}`
                  : "No changes recorded yet"}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Add admins or change their level on the Users & Admins page.
        </p>
      </section>
    </>
  );
}

function SharedAiInstructions({
  instructions,
  canEdit,
}: {
  instructions: string;
  canEdit: boolean;
}) {
  const [draft, setDraft] = useState(instructions);
  const queryClient = useQueryClient();
  const saveFn = useServerFn(saveSharedAiInstructions);
  const dirty = draft.trim() !== instructions;
  const save = useMutation({
    mutationFn: () => saveFn({ data: { instructions: draft } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["platform-settings"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-history"] });
      toast.success("Shared AI instructions saved");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not save shared instructions"),
  });
  return (
    <form
      className="space-y-4 rounded-2xl border bg-card p-6 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (canEdit && dirty) save.mutate();
      }}
    >
      <div>
        <h2 className="text-base font-semibold">AI instructions for all restaurants</h2>
        <p className="mt-1 text-muted-foreground">
          One shared set of instructions for phone calls, web calls and website chat at every
          restaurant. This guides the assistant; it does not retrain the model.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="shared-ai-instructions">Shared custom instructions</Label>
        <Textarea
          id="shared-ai-instructions"
          rows={9}
          maxLength={6000}
          value={draft}
          disabled={!canEdit || save.isPending}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="For example: Ask one question at a time. Answer the customer's question before asking the next one. Use friendly, everyday language."
        />
        <p className="text-xs text-muted-foreground">
          {draft.length.toLocaleString()} / 6,000 characters{dirty ? " · Unsaved changes" : ""}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        Each restaurant keeps its own agent prompt. Shared instructions take priority if the two
        conflict, but menu facts, prices, opening hours, allergy safety, payment and full
        confirmation rules always win. Do not include restaurant-specific facts, customer details or
        secret keys.
      </p>
      <p className="text-xs text-muted-foreground">
        Changes apply to new conversations after saving; calls already in progress keep their
        starting instructions. Clear this field and save to remove only the shared guidance.
      </p>
      {canEdit ? (
        <Button type="submit" disabled={!dirty || save.isPending}>
          {save.isPending && <LoaderCircle className="animate-spin" />}Save shared AI instructions
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">
          Only a full admin can change shared AI instructions.
        </p>
      )}
    </form>
  );
}

function SettingsForm({ settings, canEdit }: { settings: Settings; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [bannerEnabled, setBannerEnabled] = useState(settings.bannerEnabled);
  const [bannerMessage, setBannerMessage] = useState(settings.bannerMessage);
  const [greeting, setGreeting] = useState(settings.defaultGreeting);
  const text = (value: number | null) => (value === null ? "" : String(value));
  const [prep, setPrep] = useState(text(settings.defaultPickupPreparationMinutes));
  const [party, setParty] = useState(text(settings.defaultReservationMaxPartySize));
  const [capacity, setCapacity] = useState(text(settings.defaultReservationCapacity));
  const [slot, setSlot] = useState(text(settings.defaultReservationSlotMinutes));
  const number = (value: string) => (value.trim() === "" ? null : Number(value));

  const save = useMutation({
    mutationFn: () =>
      savePlatformSettings({
        data: {
          bannerEnabled,
          bannerMessage,
          defaultGreeting: greeting,
          defaultPickupPreparationMinutes: number(prep),
          defaultReservationMaxPartySize: number(party),
          defaultReservationCapacity: number(capacity),
          defaultReservationSlotMinutes: number(slot),
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["platform-settings"] });
      await queryClient.invalidateQueries({ queryKey: ["platform-banner"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-history"] });
      toast.success("Platform settings saved");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not save the settings"),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (bannerEnabled && !bannerMessage.trim()) {
      toast.error("Write the banner message before switching it on.");
      return;
    }
    save.mutate();
  };

  const defaults: {
    id: string;
    label: string;
    value: string;
    set: (v: string) => void;
    min: number;
    max: number;
  }[] = [
    {
      id: "prep",
      label: "Preparation time (minutes)",
      value: prep,
      set: setPrep,
      min: 0,
      max: 240,
    },
    { id: "party", label: "Largest party", value: party, set: setParty, min: 1, max: 100 },
    {
      id: "capacity",
      label: "Guests per time slot",
      value: capacity,
      set: setCapacity,
      min: 1,
      max: 1000,
    },
    { id: "slot", label: "Slot length (minutes)", value: slot, set: setSlot, min: 15, max: 360 },
  ];

  return (
    <form onSubmit={submit} className="space-y-6 rounded-2xl border bg-card p-6 text-sm">
      <fieldset disabled={!canEdit} className="space-y-6">
        <div className="space-y-3">
          <h2 className="text-base font-semibold">Message to all restaurants</h2>
          <label className="flex items-center gap-3">
            <Switch
              checked={bannerEnabled}
              onCheckedChange={setBannerEnabled}
              disabled={!canEdit}
            />
            Show a banner at the top of every restaurant's workspace
          </label>
          <div className="space-y-1.5">
            <Label htmlFor="banner-message">Banner message</Label>
            <Textarea
              id="banner-message"
              rows={2}
              maxLength={300}
              value={bannerMessage}
              onChange={(event) => setBannerMessage(event.target.value)}
              placeholder="e.g. Phone calls may be delayed tonight between 10 and 11 pm."
            />
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-semibold">Starting values for new restaurants</h2>
          <p className="text-xs text-muted-foreground">
            Leave a field empty to keep 3onShift's built-in value. Existing restaurants are not
            changed.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="default-greeting">Greeting</Label>
            <Input
              id="default-greeting"
              maxLength={500}
              value={greeting}
              onChange={(event) => setGreeting(event.target.value)}
              placeholder="Thanks for calling {name}. How can I help you today?"
            />
            <p className="text-xs text-muted-foreground">
              Write {"{name}"} where the restaurant's name should go.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {defaults.map((field) => (
              <div key={field.id} className="space-y-1.5">
                <Label htmlFor={`default-${field.id}`}>{field.label}</Label>
                <Input
                  id={`default-${field.id}`}
                  type="number"
                  min={field.min}
                  max={field.max}
                  value={field.value}
                  onChange={(event) => field.set(event.target.value)}
                  placeholder="Built-in"
                />
              </div>
            ))}
          </div>
        </div>
      </fieldset>
      {canEdit ? (
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <LoaderCircle className="animate-spin" />}
          Save platform settings
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">
          Only a full admin can change these settings.
        </p>
      )}
    </form>
  );
}

function ConnectionTests({ checks }: { checks: Settings["connectionChecks"] }) {
  const queryClient = useQueryClient();
  const run = useMutation({
    mutationFn: () => runConnectionTests(),
    onSuccess: async (results) => {
      await queryClient.invalidateQueries({ queryKey: ["platform-settings"] });
      const failed = Object.values(results).filter((check) => !check.ok).length;
      if (failed) toast.error(`${failed} connection${failed === 1 ? "" : "s"} did not pass`);
      else toast.success("All connections answered");
    },
    onError: () => toast.error("The connection tests could not run"),
  });
  return (
    <section className="rounded-2xl border bg-card p-6 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Connection tests</h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={run.isPending}
          onClick={() => run.mutate()}
        >
          {run.isPending && <LoaderCircle className="animate-spin" />}
          Run tests
        </Button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Each test only reads from the service; nothing is changed. The AI is not tested here because
        a test would use paid AI time.
      </p>
      <ul className="mt-3 divide-y">
        {CONNECTIONS.map(({ key, label }) => {
          const check = checks[key];
          return (
            <li key={key} className="grid gap-1 py-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <span className="flex items-center gap-2 font-medium">
                {!check ? null : check.ok ? (
                  <CheckCircle2 className="size-4 text-primary" />
                ) : (
                  <XCircle className="size-4 text-destructive" />
                )}
                {label}
              </span>
              <span className="text-xs text-muted-foreground">
                {check
                  ? `${check.ok ? "Passed" : "Failed"} ${formatDateTime(check.checkedAt)} · ${check.message}${
                      !check.ok && check.lastPassedAt
                        ? ` · last passed ${formatDateTime(check.lastPassedAt)}`
                        : ""
                    }`
                  : "Not tested yet"}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
