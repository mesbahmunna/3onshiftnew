import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Copy,
  HelpCircle,
  LoaderCircle,
  PhoneCall,
} from "lucide-react";
import { toast } from "sonner";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime } from "@/lib/format";
import {
  claimReadyNumber,
  confirmPhoneTest,
  getPhoneSetup,
  listReadyNumbers,
  savePhoneSetup,
  testPhoneConnection,
} from "@/lib/phone.functions";
import {
  forwardingGuide,
  forwardingRequestText,
  formatAuNumber,
  isSafeHandoverNumber,
} from "@/lib/phone-rules";
import { cn } from "@/lib/utils";

type Choice = "keep" | "new";
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

function Step({
  number,
  title,
  done,
  locked,
  children,
}: {
  number: number;
  title: string;
  done: boolean;
  locked?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn("rounded-2xl border p-5", locked && "opacity-60")}
      aria-label={`Step ${number}: ${title}`}
    >
      <div className="mb-3 flex items-center gap-3">
        {done ? (
          <CheckCircle2 className="size-5 shrink-0 text-primary" />
        ) : (
          <Circle className="size-5 shrink-0 text-muted-foreground" />
        )}
        <h3 className="font-sans text-base font-semibold">
          {number}. {title}
        </h3>
      </div>
      <div className="space-y-4 text-sm leading-6">{children}</div>
    </section>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        toast.success("Copied");
      }}
    >
      <Copy /> {label}
    </Button>
  );
}

export function PhoneSetup() {
  const { restaurant, role, refresh } = useRestaurant();
  const r = restaurant!;
  const isOwner = role === "owner";
  const queryClient = useQueryClient();
  const queryKey = ["phone-setup", r.id];
  const query = useQuery({
    queryKey,
    queryFn: () => getPhoneSetup({ data: { restaurantId: r.id } }),
  });
  const save = useServerFn(savePhoneSetup);
  const confirm = useServerFn(confirmPhoneTest);
  const listReady = useServerFn(listReadyNumbers);
  const claim = useServerFn(claimReadyNumber);
  const runTest = useServerFn(testPhoneConnection);
  const reload = async () => {
    await Promise.all([queryClient.invalidateQueries({ queryKey }), refresh()]);
  };

  const setup = query.data?.setup ?? null;
  const aiNumber = r.phone_number;
  const [forwarding, setForwarding] = useState<{
    existing_number: string;
    service_type: string;
    forwarding_mode: string;
  } | null>(null);
  const [pickedChoice, setPickedChoice] = useState<Choice | null>(null);
  const [picked, setPicked] = useState("");
  const choice: Choice = pickedChoice ?? (setup?.number_choice === "new" ? "new" : "keep");

  useEffect(() => {
    if (!query.isSuccess) return;
    setForwarding(
      (current) =>
        current ?? {
          existing_number: setup?.existing_number || r.phone,
          service_type: setup?.service_type ?? "",
          forwarding_mode: setup?.forwarding_mode || "unanswered",
        },
    );
  }, [query.isSuccess, setup, r]);

  const readyNumbers = useQuery({
    queryKey: ["phone-ready-numbers", r.id],
    queryFn: () => listReady({ data: { restaurantId: r.id } }),
    enabled: isOwner && !aiNumber,
    staleTime: 30_000,
    refetchInterval: 30_000,
    retry: false,
  });
  const claimNumber = useMutation({
    mutationFn: () =>
      claim({ data: { restaurantId: r.id, phoneNumber: picked, costsAccepted: true } }),
    onSuccess: async (result) => {
      await reload();
      if (result.status === "active") toast.success("Your AI number is active");
      else {
        toast.message(result.message);
        setPicked("");
        void readyNumbers.refetch();
      }
    },
    onError: (error) => toast.error(message(error)),
  });
  const choose = useMutation({
    mutationFn: (number_choice: Choice) => save({ data: { restaurantId: r.id, number_choice } }),
    onSuccess: reload,
    onError: (error) => toast.error(message(error)),
  });
  const saveForwarding = useMutation({
    mutationFn: () =>
      save({
        data: {
          restaurantId: r.id,
          existing_number: forwarding!.existing_number,
          service_type: forwarding!.service_type as "mobile",
          forwarding_mode: forwarding!.forwarding_mode as "all",
        },
      }),
    onSuccess: async () => {
      await reload();
      toast.success("Saved");
    },
    onError: (error) => toast.error(message(error)),
  });
  const confirmTest = useMutation({
    mutationFn: (kind: "ai_number" | "forwarding") =>
      confirm({ data: { restaurantId: r.id, kind } }),
    onSuccess: async () => {
      await reload();
      toast.success("Confirmed");
    },
    onError: (error) => toast.error(message(error)),
  });
  const connectionTest = useMutation({
    mutationFn: () => runTest({ data: { restaurantId: r.id } }),
    onSuccess: reload,
    onError: (error) => toast.error(message(error)),
  });

  if (query.isLoading || !forwarding)
    return <LoaderCircle className="mx-auto my-10 animate-spin text-primary" />;
  if (query.error) return <p className="text-sm text-destructive">{message(query.error)}</p>;

  const keep = choice === "keep";
  const tested = Boolean(setup?.ai_number_tested_at);
  const forwardingDone = Boolean(setup?.forwarding_confirmed_at);
  const ready = Boolean(aiNumber) && (keep ? forwardingDone : tested);
  const currentStep = !aiNumber ? 1 : !setup?.number_choice ? 2 : 3;
  const guide =
    aiNumber && setup?.service_type
      ? forwardingGuide(setup.service_type, setup.forwarding_mode || "unanswered", aiNumber)
      : null;
  const handoverSafe = isSafeHandoverNumber(
    r.transfer_phone,
    aiNumber,
    setup?.existing_number || null,
  );
  const lastCall = query.data?.lastCall ?? null;
  const lastCallLine = (
    <p className="flex flex-wrap items-center gap-2">
      <PhoneCall className="size-4" />
      {lastCall
        ? `Last phone call received ${formatDateTime(lastCall.started_at, r.timezone)} — ${lastCall.outcome.replace("_", " ")}`
        : "No phone call received yet."}{" "}
      <Button type="button" variant="ghost" size="sm" onClick={() => void reload()}>
        Refresh
      </Button>
    </p>
  );

  return (
    <div className="space-y-5">
      <div className={cn("rounded-2xl p-5", ready ? "bg-primary/10" : "bg-muted")}>
        <p className="text-sm font-semibold">
          {ready ? "Ready to receive calls" : `Step ${currentStep} of 3`}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {aiNumber ? (
            <>
              Your AI number is{" "}
              <span className="font-semibold text-foreground">{formatAuNumber(aiNumber)}</span>.
            </>
          ) : (
            "First pick an enabled Australian AI number below, then choose whether to use it directly or forward your own number."
          )}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {aiNumber && <CopyButton value={aiNumber.replace(/^\+61/, "0")} label="Copy AI number" />}
          {!aiNumber && (
            <Button asChild variant="outline" size="sm">
              <Link to="/receptionist">Try your receptionist now, no phone needed</Link>
            </Button>
          )}
          {query.data?.isPlatformAdmin && (
            <Button asChild variant="outline" size="sm">
              <Link to="/platform/phone">Manage phone numbers</Link>
            </Button>
          )}
        </div>
      </div>
      {!isOwner && (
        <p className="text-sm text-muted-foreground">
          Only the restaurant owner can change phone setup.
        </p>
      )}

      <Step number={1} title="Select your AI phone number" done={Boolean(aiNumber)}>
        {aiNumber ? (
          <p>
            Active: <span className="font-semibold">{formatAuNumber(aiNumber)}</span>
          </p>
        ) : (
          <>
            {!isOwner && (
              <p className="text-muted-foreground">The restaurant owner can pick a number here.</p>
            )}
            {readyNumbers.isFetching && (
              <p className="flex items-center gap-2 text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" />
                Loading available numbers…
              </p>
            )}
            {readyNumbers.error && (
              <p className="text-destructive">
                {message(readyNumbers.error)}{" "}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void readyNumbers.refetch()}
                >
                  Try again
                </Button>
              </p>
            )}
            {!readyNumbers.error && readyNumbers.data?.length === 0 && (
              <p className="text-muted-foreground">
                No enabled Australian voice numbers are available right now. Please check back soon.
              </p>
            )}
            {readyNumbers.data?.length ? (
              <div className="space-y-2" role="radiogroup" aria-label="Ready numbers">
                {readyNumbers.data.map((number) => (
                  <label
                    key={number}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border p-3",
                      picked === number && "border-primary bg-primary/5",
                    )}
                  >
                    <input
                      type="radio"
                      name="ready-number"
                      checked={picked === number}
                      onChange={() => setPicked(number)}
                    />
                    <span className="font-semibold">{formatAuNumber(number)}</span>
                    <span className="text-muted-foreground">Ready now</span>
                  </label>
                ))}
                <p className="rounded-xl bg-muted p-3">
                  No charge to your restaurant while 3onShift is free: 3onShift covers the AI number
                  and its call costs, and will tell you before that changes. Your own phone company
                  may still charge for forwarded calls. Activating means you accept these cost
                  terms.
                </p>
                <Button
                  type="button"
                  disabled={!picked || claimNumber.isPending}
                  onClick={() => claimNumber.mutate()}
                >
                  {claimNumber.isPending && <LoaderCircle className="animate-spin" />}Accept and
                  activate number
                </Button>
              </div>
            ) : null}
          </>
        )}
      </Step>

      <Step
        number={2}
        title="Use this number or your own number"
        done={Boolean(aiNumber) && Boolean(setup?.number_choice)}
        locked={!aiNumber}
      >
        {!aiNumber ? (
          <p className="text-muted-foreground">Select and activate an AI phone number first.</p>
        ) : (
          <>
            {isOwner && (
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["new", "Use this number", "Guests call your AI phone number directly."],
                    [
                      "keep",
                      "Use my own number",
                      "Keep your existing restaurant number and forward calls to your AI number.",
                    ],
                  ] as const
                ).map(([value, title, text]) => (
                  <Button
                    variant="outline"
                    key={value}
                    type="button"
                    disabled={choose.isPending}
                    aria-pressed={choice === value}
                    onClick={() => {
                      setPickedChoice(value);
                      choose.mutate(value);
                    }}
                    className={cn(
                      "h-auto whitespace-normal rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed flex-col items-start gap-0",
                      choice === value ? "border-primary bg-primary/5" : "hover:bg-muted",
                    )}
                  >
                    <span className="block font-semibold">{title}</span>
                    <span className="mt-1 block text-muted-foreground">{text}</span>
                  </Button>
                ))}
              </div>
            )}
            <p className="text-muted-foreground">
              {keep
                ? "Forward calls from your existing restaurant number to your AI number below."
                : "Guests call your selected AI number directly—no forwarding needed."}
            </p>
          </>
        )}
      </Step>

      {keep ? (
        <Step
          number={3}
          title="Forward your calls and test"
          done={forwardingDone}
          locked={!aiNumber}
        >
          {!aiNumber ? (
            <p className="text-muted-foreground">Opens once your AI number is active.</p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="phone-existing">Your restaurant number</Label>
                  <Input
                    id="phone-existing"
                    disabled={!isOwner}
                    value={forwarding.existing_number}
                    placeholder="(03) 9000 0000"
                    onChange={(event) =>
                      setForwarding({ ...forwarding, existing_number: event.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone-service">Type of phone service</Label>
                  <select
                    id="phone-service"
                    disabled={!isOwner}
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={forwarding.service_type}
                    onChange={(event) =>
                      setForwarding({ ...forwarding, service_type: event.target.value })
                    }
                  >
                    <option value="">Choose…</option>
                    <option value="mobile">Mobile</option>
                    <option value="landline">Landline</option>
                    <option value="hosted">Business phone system</option>
                    <option value="other">Other / not sure</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone-mode">Forward</Label>
                  <select
                    id="phone-mode"
                    disabled={!isOwner}
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={forwarding.forwarding_mode}
                    onChange={(event) =>
                      setForwarding({ ...forwarding, forwarding_mode: event.target.value })
                    }
                  >
                    <option value="unanswered">Only unanswered or busy calls</option>
                    <option value="all">All calls</option>
                  </select>
                </div>
              </div>
              {isOwner && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saveForwarding.isPending || !forwarding.service_type}
                  onClick={() => saveForwarding.mutate()}
                >
                  Show my steps
                </Button>
              )}
              {guide && (
                <div className="space-y-3 rounded-xl bg-muted p-4">
                  <ol className="list-decimal space-y-1 pl-5">
                    {guide.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <p>
                    <span className="font-semibold">To turn it off:</span> {guide.turnOff}
                  </p>
                  <p className="text-muted-foreground">
                    {guide.note} Forwarding only at certain hours depends on your phone company; ask
                    them if you need it.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {guide.dialCode && (
                      <CopyButton value={guide.dialCode} label={`Copy ${guide.dialCode}`} />
                    )}
                    <CopyButton
                      value={forwardingRequestText(
                        r.name,
                        setup?.existing_number ?? "",
                        setup?.forwarding_mode || "unanswered",
                        aiNumber,
                      )}
                      label="Copy a request for my phone company"
                    />
                  </div>
                </div>
              )}
              {guide && !forwardingDone && (
                <>
                  <p className="text-muted-foreground">
                    Then call your restaurant number from another phone. When the AI receptionist
                    answers with your greeting, confirm below.
                  </p>
                  {lastCallLine}
                  {isOwner && (
                    <Button
                      type="button"
                      disabled={confirmTest.isPending}
                      onClick={() => confirmTest.mutate("forwarding")}
                    >
                      The AI answered my restaurant number
                    </Button>
                  )}
                </>
              )}
              {forwardingDone && (
                <p>
                  Forwarding confirmed by you on{" "}
                  {formatDateTime(setup!.forwarding_confirmed_at!, r.timezone)}.
                </p>
              )}
            </>
          )}
        </Step>
      ) : (
        <Step number={3} title="Make a test call" done={tested} locked={!aiNumber}>
          {aiNumber ? (
            <>
              <p className="text-muted-foreground">
                From another phone, call{" "}
                <span className="font-semibold text-foreground">{formatAuNumber(aiNumber)}</span>.
                Listen to the greeting and check it's your restaurant.
              </p>
              {lastCallLine}
              {tested ? (
                <p>
                  AI number working — confirmed{" "}
                  {formatDateTime(setup!.ai_number_tested_at!, r.timezone)}.
                </p>
              ) : (
                isOwner && (
                  <Button
                    type="button"
                    disabled={confirmTest.isPending}
                    onClick={() => confirmTest.mutate("ai_number")}
                  >
                    I heard the right greeting
                  </Button>
                )
              )}
            </>
          ) : (
            <p className="text-muted-foreground">Opens once your AI number is active.</p>
          )}
        </Step>
      )}

      {aiNumber && isOwner && (
        <section className="rounded-2xl border p-5 text-sm leading-6" aria-label="Connection test">
          <h3 className="font-sans text-base font-semibold">Connection test</h3>
          <p className="mt-2 text-muted-foreground">
            Checks that your AI number is set up to reach your receptionist. It doesn't place a
            call.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-3"
            disabled={connectionTest.isPending}
            onClick={() => connectionTest.mutate()}
          >
            {connectionTest.isPending && <LoaderCircle className="animate-spin" />}Test connection
          </Button>
          {connectionTest.data && (
            <ul className="mt-4 space-y-2">
              {connectionTest.data.map((check) => (
                <li key={check.label} className="flex items-start gap-3">
                  {check.status === "ok" ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" />
                  ) : check.status === "problem" ? (
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
                  ) : (
                    <HelpCircle className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0">
                    <span className="font-semibold">{check.label}:</span> {check.detail}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="rounded-2xl border p-5 text-sm leading-6">
        <h3 className="font-sans text-base font-semibold">Staff handover</h3>
        <p className="mt-2 text-muted-foreground">
          {handoverSafe
            ? `Callers who ask for a person are put through to ${r.transfer_phone}.`
            : r.transfer_phone
              ? "Your staff handover number is the same as a number answered by the AI, so handover is switched off to avoid a loop. Use a different number, such as a staff mobile."
              : "No staff handover number is set, so the AI takes a callback request instead."}{" "}
          Pausing the receptionist in 3onShift doesn't turn off forwarding at your phone company.
        </p>
        <Button asChild variant="outline" size="sm" className="mt-3">
          <Link to="/settings" search={{ tab: "voice" }}>
            Change handover number
          </Link>
        </Button>
      </div>
    </div>
  );
}
