import { cloneElement, useEffect, useId, useState, type FormEvent, type ReactElement } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { VoiceAccentFields } from "@/components/voice-accent-fields";
import { AdvancedReservationSettings } from "@/components/advanced-reservation-settings";
import { useRestaurant } from "@/components/restaurant-provider";
import { updateRestaurant } from "@/lib/workspace.functions";
import { generateAgentPrompt } from "@/lib/agent-prompt.functions";
import { AGENT_PROMPT_MAX_LENGTH } from "@/lib/agent-prompt";
import { getDeliveryAreas, saveDeliveryAreas } from "@/lib/menu.functions";
import { AUSTRALIAN_STATES, STATE_TIMEZONES } from "@/lib/format";
import { WIDGET_COLOR_PRESETS, normaliseHexColor } from "@/lib/widget-theme";

export function RestaurantDetailsForm({ onSaved }: { onSaved?: () => void }) {
  const { restaurant, refresh } = useRestaurant();
  const [form, setForm] = useState({
    name: restaurant!.name,
    phone: restaurant!.phone,
    notification_email: restaurant!.notification_email,
    address_line1: restaurant!.address_line1,
    suburb: restaurant!.suburb,
    state: restaurant!.state as (typeof AUSTRALIAN_STATES)[number],
    postcode: restaurant!.postcode,
    cuisine_type: restaurant!.cuisine_type,
    description: restaurant!.description,
    pickup_enabled: restaurant!.pickup_enabled,
    delivery_enabled: restaurant!.delivery_enabled,
  });
  const [saving, setSaving] = useState(false);
  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  async function save(event?: FormEvent) {
    event?.preventDefault();
    setSaving(true);
    try {
      await updateRestaurant({
        data: {
          restaurantId: restaurant!.id,
          ...form,
          timezone: STATE_TIMEZONES[form.state] ?? "Australia/Melbourne",
        },
      });
      await refresh();
      toast.success("Restaurant details saved");
      onSaved?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save details");
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Restaurant name">
          <Input
            required
            minLength={2}
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field label="Restaurant phone (+61)">
          <Input
            required
            value={form.phone}
            onChange={(e) => set("phone", e.target.value)}
            placeholder="Add your phone number"
          />
        </Field>
        <Field label="Order notification email">
          <Input
            required
            type="email"
            value={form.notification_email}
            onChange={(e) => set("notification_email", e.target.value)}
          />
        </Field>
        <Field label="Cuisine type">
          <Input
            value={form.cuisine_type}
            onChange={(e) => set("cuisine_type", e.target.value)}
            placeholder="Modern Australian"
          />
        </Field>
        <Field label="Street address">
          <Input
            required
            value={form.address_line1}
            onChange={(e) => set("address_line1", e.target.value)}
            placeholder="123 Smith Street"
          />
        </Field>
        <Field label="Suburb">
          <Input required value={form.suburb} onChange={(e) => set("suburb", e.target.value)} />
        </Field>
        <Field label="State">
          <select
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={form.state}
            onChange={(e) => set("state", e.target.value as (typeof AUSTRALIAN_STATES)[number])}
          >
            {AUSTRALIAN_STATES.map((state) => (
              <option key={state}>{state}</option>
            ))}
          </select>
        </Field>
        <Field label="Postcode">
          <Input
            required
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            value={form.postcode}
            onChange={(e) => set("postcode", e.target.value)}
          />
        </Field>
      </div>
      <Field label="Short description for the receptionist">
        <Textarea
          rows={3}
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            ["pickup_enabled", "Pickup orders"],
            ["delivery_enabled", "Delivery orders"],
          ] as const
        ).map(([key, label]) => (
          <label
            key={key}
            className="flex items-center justify-between rounded-2xl border bg-card p-4 text-sm font-medium"
          >
            {label}
            <Switch checked={form[key]} onCheckedChange={(value) => set(key, value)} />
          </label>
        ))}
      </div>
      <SaveButton saving={saving} label="Save restaurant details" />
    </form>
  );
}

export function OrderingRulesForm({ onSaved }: { onSaved?: () => void }) {
  const { restaurant, refresh } = useRestaurant();
  const restaurantId = restaurant!.id;
  const queryClient = useQueryClient();
  const areasQuery = useQuery({
    queryKey: ["delivery-areas", restaurantId],
    queryFn: () => getDeliveryAreas({ data: { restaurantId } }),
  });
  const [areas, setAreas] = useState("");
  const [form, setForm] = useState({
    pickup_preparation_minutes: restaurant!.pickup_preparation_minutes,
    pickup_notice_minutes: restaurant!.pickup_notice_minutes,
    scheduled_pickup: restaurant!.scheduled_pickup,
    delivery_minimum: (restaurant!.delivery_minimum_cents / 100).toFixed(2),
    delivery_fee: (restaurant!.delivery_fee_cents / 100).toFixed(2),
    delivery_eta_minutes: restaurant!.delivery_eta_minutes,
  });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (areasQuery.data)
      setAreas(
        areasQuery.data
          .map((area) => `${area.postcode}${area.suburb ? ` ${area.suburb}` : ""}`)
          .join("\n"),
      );
  }, [areasQuery.data]);
  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const parsedAreas = areas
        .split(/\n|,/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [postcode, ...suburb] = line.split(/\s+/);
          return { postcode: postcode ?? "", suburb: suburb.join(" ") };
        });
      await updateRestaurant({
        data: {
          restaurantId,
          pickup_preparation_minutes: form.pickup_preparation_minutes,
          pickup_notice_minutes: form.pickup_notice_minutes,
          scheduled_pickup: form.scheduled_pickup,
          delivery_minimum_cents: Math.round(Number(form.delivery_minimum) * 100),
          delivery_fee_cents: Math.round(Number(form.delivery_fee) * 100),
          delivery_eta_minutes: form.delivery_eta_minutes,
        },
      });
      await saveDeliveryAreas({ data: { restaurantId, areas: parsedAreas } });
      await Promise.all([
        refresh(),
        queryClient.invalidateQueries({ queryKey: ["delivery-areas", restaurantId] }),
      ]);
      toast.success("Ordering rules saved");
      onSaved?.();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Check the ordering rules and postcodes",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-7">
      <section>
        <h3 className="font-sans text-base font-semibold">Pickup</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Estimated preparation time (minutes)">
            <Input
              type="number"
              min={0}
              max={240}
              value={form.pickup_preparation_minutes}
              onChange={(e) => set("pickup_preparation_minutes", Number(e.target.value))}
            />
          </Field>
          <Field label="Earliest notice required (minutes)">
            <Input
              type="number"
              min={0}
              max={240}
              value={form.pickup_notice_minutes}
              onChange={(e) => set("pickup_notice_minutes", Number(e.target.value))}
            />
          </Field>
        </div>
        <label className="mt-4 flex items-center justify-between rounded-2xl border bg-card p-4 text-sm font-medium">
          Allow callers to schedule a pickup time
          <Switch
            checked={form.scheduled_pickup}
            onCheckedChange={(value) => set("scheduled_pickup", value)}
          />
        </label>
      </section>
      <section className="border-t pt-6">
        <h3 className="font-sans text-base font-semibold">Delivery</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Minimum order (AUD)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={form.delivery_minimum}
              onChange={(e) => set("delivery_minimum", e.target.value)}
            />
          </Field>
          <Field label="Delivery fee (AUD)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={form.delivery_fee}
              onChange={(e) => set("delivery_fee", e.target.value)}
            />
          </Field>
          <Field label="Estimated time (minutes)">
            <Input
              type="number"
              min={0}
              max={300}
              value={form.delivery_eta_minutes}
              onChange={(e) => set("delivery_eta_minutes", Number(e.target.value))}
            />
          </Field>
        </div>
        <div className="mt-4">
          <Label htmlFor="delivery-areas" className="mb-2 block">
            Delivery postcodes and suburbs
          </Label>
          <Textarea
            id="delivery-areas"
            rows={4}
            value={areas}
            onChange={(e) => setAreas(e.target.value)}
            placeholder={"3065 Fitzroy\n3068 Clifton Hill"}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            One per line: postcode followed by an optional suburb.
          </p>
        </div>
      </section>
      <SaveButton saving={saving || areasQuery.isLoading} label="Save ordering rules" />
    </form>
  );
}

export function ReservationRulesForm({ onSaved }: { onSaved?: () => void }) {
  const { restaurant, refresh } = useRestaurant();
  const [form, setForm] = useState({
    reservations_enabled: restaurant?.reservations_enabled ?? false,
    reservation_max_party_size: restaurant?.reservation_max_party_size ?? 1,
    reservation_advance_days: restaurant?.reservation_advance_days ?? 30,
    reservation_min_party_size: restaurant?.reservation_min_party_size ?? 1,
    reservation_notice_minutes: restaurant?.reservation_notice_minutes ?? 10,
    reservation_requires_approval: restaurant?.reservation_requires_approval ?? false,
    reservation_custom_question: restaurant?.reservation_custom_question ?? "",
    reservation_question_required: restaurant?.reservation_question_required ?? false,
    reservation_guest_email_required: restaurant?.reservation_guest_email_required ?? false,
    reservation_self_service_enabled: restaurant?.reservation_self_service_enabled ?? true,
    reservation_change_notice_minutes: restaurant?.reservation_change_notice_minutes ?? 60,
    reservation_color: normaliseHexColor(restaurant?.reservation_color, "#0d1424"),
    notification_email: restaurant?.notification_email ?? "",
  });
  useEffect(() => {
    if (!restaurant) return;
    setForm({
      reservations_enabled: restaurant.reservations_enabled,
      reservation_max_party_size: restaurant.reservation_max_party_size,
      reservation_advance_days: restaurant.reservation_advance_days,
      reservation_min_party_size: restaurant.reservation_min_party_size,
      reservation_notice_minutes: restaurant.reservation_notice_minutes,
      reservation_requires_approval: restaurant.reservation_requires_approval,
      reservation_custom_question: restaurant.reservation_custom_question,
      reservation_question_required: restaurant.reservation_question_required,
      reservation_guest_email_required: restaurant.reservation_guest_email_required,
      reservation_self_service_enabled: restaurant.reservation_self_service_enabled,
      reservation_change_notice_minutes: restaurant.reservation_change_notice_minutes,
      reservation_color: normaliseHexColor(restaurant.reservation_color, "#0d1424"),
      notification_email: restaurant.notification_email ?? "",
    });
  }, [restaurant]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!restaurant || saving) return;
    setSaveError(null);
    setSaving(true);
    try {
      const trimmedEmail = form.notification_email.trim();
      await updateRestaurant({
        data: {
          restaurantId: restaurant.id,
          reservations_enabled: form.reservations_enabled,
          reservation_capacity: 1000,
          reservation_max_party_size: form.reservation_max_party_size,
          reservation_advance_days: form.reservation_advance_days,
          reservation_min_party_size: form.reservation_min_party_size,
          reservation_notice_minutes: form.reservation_notice_minutes,
          reservation_requires_approval: form.reservation_requires_approval,
          reservation_custom_question: form.reservation_custom_question,
          reservation_question_required: form.reservation_question_required,
          reservation_guest_email_required: form.reservation_guest_email_required,
          reservation_self_service_enabled: form.reservation_self_service_enabled,
          reservation_change_notice_minutes: form.reservation_change_notice_minutes,
          reservation_color: normaliseHexColor(form.reservation_color, "#0d1424"),
          notification_email: trimmedEmail,
        },
      });
      await refresh();
      toast.success("Reservation rules saved");
      onSaved?.();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save reservation rules";
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div>
      <form onSubmit={save} className="space-y-6">
        <fieldset disabled={saving} className="space-y-6">
          <label className="flex items-center justify-between gap-4 rounded-lg border bg-muted/30 p-4">
            <div>
              <p className="text-sm font-semibold">Accept online &amp; AI table bookings</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Allow guests to book tables via your website embed, chat widget, and AI phone calls.
              </p>
            </div>
            <Switch
              aria-label="Accept online and AI table bookings"
              checked={form.reservations_enabled}
              onCheckedChange={(checked) => setForm({ ...form, reservations_enabled: checked })}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Minimum guest">
              <Input
                type="number"
                required
                min={1}
                max={form.reservation_max_party_size}
                value={form.reservation_min_party_size}
                onChange={(e) =>
                  setForm({ ...form, reservation_min_party_size: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Lead-time notice (minutes)">
              <Input
                type="number"
                required
                min={0}
                max={10080}
                value={form.reservation_notice_minutes}
                onChange={(e) =>
                  setForm({ ...form, reservation_notice_minutes: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Maximum guest">
              <Input
                required
                type="number"
                min={1}
                max={100}
                value={form.reservation_max_party_size}
                onChange={(e) =>
                  setForm({ ...form, reservation_max_party_size: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Advance booking window (days)">
              <Input
                required
                type="number"
                min={1}
                max={365}
                value={form.reservation_advance_days}
                onChange={(e) =>
                  setForm({ ...form, reservation_advance_days: Number(e.target.value) })
                }
              />
            </Field>
            <div className="sm:col-span-2">
              <Label htmlFor="reservation-notify-email" className="mb-2 block">
                Booking notification email
              </Label>
              <Input
                id="reservation-notify-email"
                required
                type="email"
                value={form.notification_email}
                onChange={(e) => setForm({ ...form, notification_email: e.target.value })}
                placeholder="bookings@yourrestaurant.com"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Booking alerts are emailed here. Choose which ones under Settings, Notifications.
              </p>
            </div>
          </div>
          <div className="space-y-4 border-t pt-5">
            {(
              [
                [
                  "reservation_requires_approval",
                  "Require approval before confirming guest bookings",
                ],
                ["reservation_guest_email_required", "Require guest email addresses"],
                ["reservation_self_service_enabled", "Allow guests to reschedule or cancel"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-4 text-sm">
                {label}
                <Switch
                  checked={form[key]}
                  onCheckedChange={(checked) => setForm({ ...form, [key]: checked })}
                />
              </label>
            ))}
            <Field label="Guest change cutoff (minutes before booking)">
              <Input
                type="number"
                min={0}
                max={10080}
                required
                value={form.reservation_change_notice_minutes}
                onChange={(e) =>
                  setForm({ ...form, reservation_change_notice_minutes: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Custom booking question">
              <Input
                maxLength={300}
                required={form.reservation_question_required}
                value={form.reservation_custom_question}
                onChange={(e) => setForm({ ...form, reservation_custom_question: e.target.value })}
              />
            </Field>
            <label className="flex items-center justify-between gap-4 text-sm">
              Require an answer
              <Switch
                checked={form.reservation_question_required}
                onCheckedChange={(checked) =>
                  setForm({ ...form, reservation_question_required: checked })
                }
              />
            </label>

            <div className="space-y-2 border-t pt-4">
              <Label>Booking calendar brand colour</Label>
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { label: "Midnight", hex: "#0d1424" },
                  ...WIDGET_COLOR_PRESETS.filter((p) => p.hex !== "#0f172a"),
                ].map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setForm({ ...form, reservation_color: preset.hex })}
                    title={preset.label}
                    aria-label={preset.label}
                    style={{ backgroundColor: preset.hex }}
                    className={`size-8 rounded-full border-2 transition-transform ${
                      form.reservation_color === preset.hex
                        ? "scale-110 border-foreground"
                        : "border-white shadow-xs"
                    }`}
                  />
                ))}
                <label className="ml-1 inline-flex items-center gap-2 rounded-xl border bg-background px-2.5 py-1 text-xs">
                  <input
                    type="color"
                    value={normaliseHexColor(form.reservation_color, "#0d1424")}
                    onChange={(e) =>
                      setForm({ ...form, reservation_color: e.target.value.toLowerCase() })
                    }
                    aria-label="Pick booking calendar colour"
                    className="size-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono uppercase">{form.reservation_color}</span>
                </label>
              </div>
              <p className="text-xs text-muted-foreground">
                Applied to your public booking page and embedded reservation calendar.
              </p>
            </div>
          </div>
        </fieldset>
        {saveError && (
          <p role="alert" className="text-sm text-destructive">
            {saveError}
          </p>
        )}
        <SaveButton saving={saving} label="Save reservation rules" />
      </form>
      <AdvancedReservationSettings />
    </div>
  );
}

export function VoiceSettingsForm({ onSaved }: { onSaved?: () => void }) {
  const { restaurant, refresh } = useRestaurant();
  const initialQuestions = Array.isArray(restaurant!.common_questions)
    ? restaurant!.common_questions
        .filter(
          (item): item is { question: string; answer: string } =>
            typeof item === "object" && item !== null && "question" in item && "answer" in item,
        )
        .map((item) => ({ question: String(item.question), answer: String(item.answer) }))
    : [];
  const defaultAgentName = (raw: string | null | undefined) => {
    const trimmed = raw?.trim();
    return !trimmed || /^dine\s*line$/i.test(trimmed) ? "Ella" : trimmed;
  };
  const [form, setForm] = useState({
    receptionist_name: defaultAgentName(restaurant!.receptionist_name),
    greeting: restaurant!.greeting,
    transfer_phone: restaurant!.transfer_phone,
    voice: restaurant!.voice || "quartz",
    allergen_policy: restaurant!.allergen_policy,
    agent_prompt: restaurant!.agent_prompt ?? "",
  });
  const [questions, setQuestions] = useState(initialQuestions);
  const [saving, setSaving] = useState(false);
  const generate = useServerFn(generateAgentPrompt);
  const [generating, setGenerating] = useState(false);
  async function generateWithAi() {
    if (
      form.agent_prompt.trim() &&
      !window.confirm("Replace the current prompt with a new one written by AI?")
    )
      return;
    setGenerating(true);
    try {
      const result = await generate({ data: { restaurantId: restaurant!.id } });
      if (result.error) toast.error(result.error);
      else {
        setForm((current) => ({ ...current, agent_prompt: result.prompt }));
        toast.success("Prompt written. Review it, then save.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The prompt could not be generated");
    } finally {
      setGenerating(false);
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await updateRestaurant({
        data: {
          restaurantId: restaurant!.id,
          ...form,
          common_questions: questions.filter((item) => item.question.trim() && item.answer.trim()),
        },
      });
      await refresh();
      toast.success("Receptionist settings saved");
      onSaved?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save receptionist settings");
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-6">
      <Field label="Receptionist name">
        <Input
          required
          placeholder="Ella"
          value={form.receptionist_name}
          onChange={(e) => setForm({ ...form, receptionist_name: e.target.value })}
        />
      </Field>
      <VoiceAccentFields
        value={form.voice}
        onChange={(nextVoice) => setForm({ ...form, voice: nextVoice })}
        greeting={form.greeting}
        receptionistName={form.receptionist_name}
      />
      <Field label="Opening greeting">
        <Textarea
          rows={3}
          required
          value={form.greeting}
          onChange={(e) => setForm({ ...form, greeting: e.target.value })}
        />
      </Field>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="agent-prompt">Prompt for agent</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={generateWithAi}
            disabled={generating}
          >
            {generating ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
            {generating ? "Writing…" : "Generate with AI"}
          </Button>
        </div>
        <Textarea
          id="agent-prompt"
          rows={12}
          maxLength={AGENT_PROMPT_MAX_LENGTH}
          value={form.agent_prompt}
          disabled={generating}
          onChange={(e) => setForm({ ...form, agent_prompt: e.target.value })}
          placeholder="Training and instructions for your AI assistant: how to talk, what to recommend, things to know about your menu."
        />
        <p className="text-xs text-muted-foreground">
          Used on phone calls, website chat and Talk. Generate with AI studies your restaurant
          details and menu and writes this for you; edit it freely, then save.{" "}
          {form.agent_prompt.length}/{AGENT_PROMPT_MAX_LENGTH}
        </p>
      </div>
      <Field label="Staff handover or callback number (+61)">
        <Input
          value={form.transfer_phone}
          onChange={(e) => setForm({ ...form, transfer_phone: e.target.value })}
          placeholder="+61 3 9123 4567"
        />
      </Field>
      <Field label="Allergy and special-request wording">
        <Textarea
          rows={3}
          value={form.allergen_policy}
          onChange={(e) => setForm({ ...form, allergen_policy: e.target.value })}
        />
      </Field>
      <div>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="font-sans text-base font-semibold">
              Common questions and approved answers
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Add parking, accessibility, BYO or other restaurant-specific information.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setQuestions([...questions, { question: "", answer: "" }])}
          >
            <Plus /> Add answer
          </Button>
        </div>
        <div className="space-y-3">
          {questions.map((item, index) => (
            <div key={index} className="relative rounded-2xl border bg-card p-4">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-2 top-2"
                onClick={() => setQuestions(questions.filter((_, i) => i !== index))}
                aria-label="Remove question"
              >
                <Trash2 />
              </Button>
              <div className="space-y-3 pr-8">
                <Input
                  value={item.question}
                  onChange={(e) =>
                    setQuestions(
                      questions.map((q, i) =>
                        i === index ? { ...q, question: e.target.value } : q,
                      ),
                    )
                  }
                  placeholder="Question, e.g. Do you have accessible parking?"
                />
                <Textarea
                  rows={2}
                  value={item.answer}
                  onChange={(e) =>
                    setQuestions(
                      questions.map((q, i) => (i === index ? { ...q, answer: e.target.value } : q)),
                    )
                  }
                  placeholder="Approved answer"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <SaveButton saving={saving} label="Save receptionist settings" />
    </form>
  );
}

function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const generatedId = useId();
  const id = children.props.id ?? generatedId;
  return (
    <div>
      <Label htmlFor={id} className="mb-2 block">
        {label}
      </Label>
      {cloneElement(children, { id })}
    </div>
  );
}
function SaveButton({ saving, label }: { saving: boolean; label: string }) {
  return (
    <Button type="submit" disabled={saving} className="mt-6 rounded-xl">
      {saving && <LoaderCircle className="animate-spin" />}
      {label}
    </Button>
  );
}
