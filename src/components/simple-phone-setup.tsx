import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Copy, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { useRestaurant } from "@/components/restaurant-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forwardingGuide, forwardingRequestText, formatAuNumber } from "@/lib/phone-rules";
import {
  claimReadyNumber,
  getPhoneSetup,
  listReadyNumbers,
  savePhoneSetup,
} from "@/lib/phone.functions";
import { cn } from "@/lib/utils";

type Choice = "keep" | "new";

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

export function SimplePhoneSetup() {
  const { restaurant, role, refresh } = useRestaurant();
  const r = restaurant!;
  const isOwner = role === "owner";
  const queryClient = useQueryClient();
  const queryKey = ["phone-setup", r.id];

  const setupQuery = useQuery({
    queryKey,
    queryFn: () => getPhoneSetup({ data: { restaurantId: r.id } }),
  });

  const saveFn = useServerFn(savePhoneSetup);
  const listReadyFn = useServerFn(listReadyNumbers);
  const claimFn = useServerFn(claimReadyNumber);

  const [pickedChoice, setPickedChoice] = useState<Choice | null>(null);
  const [pickedNumber, setPickedNumber] = useState("");
  const [forwarding, setForwarding] = useState<{
    existing_number: string;
    service_type: string;
    forwarding_mode: string;
  } | null>(null);

  const setup = setupQuery.data?.setup ?? null;
  const aiNumber = r.phone_number;
  const choice: Choice = pickedChoice ?? (setup?.number_choice === "new" ? "new" : "keep");

  useEffect(() => {
    if (!setupQuery.isSuccess) return;
    setForwarding(
      (current) =>
        current ?? {
          existing_number: setup?.existing_number || r.phone,
          service_type: setup?.service_type ?? "",
          forwarding_mode: setup?.forwarding_mode || "unanswered",
        },
    );
  }, [setupQuery.isSuccess, setup, r.phone]);

  const reload = async () => {
    await Promise.all([queryClient.invalidateQueries({ queryKey }), refresh()]);
  };

  const readyNumbers = useQuery({
    queryKey: ["phone-ready-numbers", r.id],
    queryFn: () => listReadyFn({ data: { restaurantId: r.id } }),
    enabled: isOwner && !aiNumber,
    staleTime: 30_000,
    refetchInterval: 30_000,
    retry: false,
  });

  const claimNumber = useMutation({
    mutationFn: (phoneNumber: string) =>
      claimFn({ data: { restaurantId: r.id, phoneNumber, costsAccepted: true } }),
    onSuccess: async (result) => {
      await reload();
      if (result.status === "active") {
        toast.success("Your AI number is active");
      } else {
        toast.message(result.message);
        setPickedNumber("");
        void readyNumbers.refetch();
      }
    },
    onError: (error) => {
      setPickedNumber("");
      toast.error(errorMessage(error));
    },
  });

  const choose = useMutation({
    mutationFn: (number_choice: Choice) => saveFn({ data: { restaurantId: r.id, number_choice } }),
    onSuccess: reload,
    onError: (error) => toast.error(errorMessage(error)),
  });

  const saveForwarding = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          restaurantId: r.id,
          existing_number: forwarding!.existing_number,
          service_type: forwarding!.service_type as "mobile",
          forwarding_mode: forwarding!.forwarding_mode as "all",
        },
      }),
    onSuccess: async () => {
      await reload();
      toast.success("Forwarding steps ready");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  if (setupQuery.isLoading || !forwarding) {
    return <LoaderCircle className="mx-auto my-10 animate-spin text-primary" />;
  }
  if (setupQuery.error) {
    return <p className="text-sm text-destructive">{errorMessage(setupQuery.error)}</p>;
  }

  if (!isOwner) {
    return (
      <p className="rounded-2xl border p-5 text-sm text-muted-foreground">
        Only the restaurant owner can select and activate a phone number.
      </p>
    );
  }

  const guide =
    aiNumber && setup?.service_type
      ? forwardingGuide(setup.service_type, setup.forwarding_mode || "unanswered", aiNumber)
      : null;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-3 font-sans text-base font-semibold">1. Select your AI phone number</h3>
        {aiNumber ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="size-5 shrink-0 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Active AI phone number</p>
                <p className="font-semibold text-foreground">{formatAuNumber(aiNumber)}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(aiNumber.replace(/^\+61/, "0"));
                toast.success("Copied");
              }}
            >
              <Copy /> Copy number
            </Button>
          </div>
        ) : (
          <>
            {readyNumbers.isFetching && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" /> Loading available numbers…
              </p>
            )}
            {readyNumbers.error && (
              <p className="text-sm text-destructive">
                {errorMessage(readyNumbers.error)}{" "}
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
              <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
                No enabled Australian numbers are available right now. You can finish setup and
                connect a number later in Settings → Phone.
              </p>
            )}
            {readyNumbers.data?.length ? (
              <div className="space-y-2.5" role="list" aria-label="Available Australian numbers">
                {readyNumbers.data.map((number) => {
                  const isActivating = claimNumber.isPending && pickedNumber === number;
                  return (
                    <button
                      key={number}
                      type="button"
                      disabled={claimNumber.isPending}
                      onClick={() => {
                        setPickedNumber(number);
                        claimNumber.mutate(number);
                      }}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between rounded-2xl border p-3.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                        isActivating
                          ? "border-primary bg-primary/5"
                          : "hover:border-primary/60 hover:bg-muted/40",
                      )}
                    >
                      <span className="font-semibold">{formatAuNumber(number)}</span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {isActivating ? (
                          <>
                            <LoaderCircle className="size-3.5 animate-spin text-primary" />
                            Activating…
                          </>
                        ) : (
                          "Click to select"
                        )}
                      </span>
                    </button>
                  );
                })}
                <p className="rounded-xl bg-muted p-3 text-xs leading-5 text-muted-foreground">
                  No charge to your restaurant while 3onShift is free: 3onShift covers the AI number
                  and its call costs. Your phone company may still charge for forwarded calls.
                  Selecting a number means you accept these cost terms.
                </p>
              </div>
            ) : null}
          </>
        )}
      </div>

      {aiNumber && (
        <div className="space-y-6 border-t pt-6">
          <div>
            <h3 className="mb-3 font-sans text-base font-semibold">
              2. Use this number or your own number
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["new", "Use this number", "Guests call your AI phone number directly."],
                  [
                    "keep",
                    "Use my own number",
                    "Keep your restaurant number and forward calls to your AI number.",
                  ],
                ] as const
              ).map(([value, title, description]) => (
                <Button
                  key={value}
                  type="button"
                  variant="outline"
                  disabled={choose.isPending}
                  aria-pressed={choice === value}
                  onClick={() => {
                    setPickedChoice(value);
                    choose.mutate(value);
                  }}
                  className={cn(
                    "h-auto flex-col items-start gap-1 whitespace-normal rounded-2xl border p-4 text-left transition-colors",
                    choice === value ? "border-primary bg-primary/5" : "hover:bg-muted",
                  )}
                >
                  <span className="font-semibold">{title}</span>
                  <span className="text-xs font-normal text-muted-foreground">{description}</span>
                </Button>
              ))}
            </div>
          </div>

          {choice === "keep" ? (
            <div className="space-y-4 rounded-2xl border p-5">
              <h4 className="font-sans text-sm font-semibold">3. Call forwarding setup</h4>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="onb-phone-existing">Your restaurant number</Label>
                  <Input
                    id="onb-phone-existing"
                    value={forwarding.existing_number}
                    placeholder="(03) 9000 0000"
                    onChange={(e) =>
                      setForwarding({ ...forwarding, existing_number: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="onb-phone-service">Phone service</Label>
                  <select
                    id="onb-phone-service"
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={forwarding.service_type}
                    onChange={(e) => setForwarding({ ...forwarding, service_type: e.target.value })}
                  >
                    <option value="">Choose…</option>
                    <option value="mobile">Mobile</option>
                    <option value="landline">Landline</option>
                    <option value="hosted">Business phone system</option>
                    <option value="other">Other / not sure</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="onb-phone-mode">Forward</Label>
                  <select
                    id="onb-phone-mode"
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={forwarding.forwarding_mode}
                    onChange={(e) =>
                      setForwarding({ ...forwarding, forwarding_mode: e.target.value })
                    }
                  >
                    <option value="unanswered">Only unanswered or busy</option>
                    <option value="all">All calls</option>
                  </select>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={saveForwarding.isPending || !forwarding.service_type}
                onClick={() => saveForwarding.mutate()}
              >
                {saveForwarding.isPending && <LoaderCircle className="animate-spin" />}
                Show my forwarding steps
              </Button>
              {guide && (
                <div className="space-y-3 rounded-xl bg-muted p-4 text-sm">
                  <ol className="list-decimal space-y-1 pl-5">
                    {guide.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <p>
                    <span className="font-semibold">To turn it off:</span> {guide.turnOff}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {guide.dialCode && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          await navigator.clipboard.writeText(guide.dialCode!);
                          toast.success("Copied");
                        }}
                      >
                        <Copy /> Copy {guide.dialCode}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        await navigator.clipboard.writeText(
                          forwardingRequestText(
                            r.name,
                            setup?.existing_number ?? "",
                            setup?.forwarding_mode || "unanswered",
                            aiNumber,
                          ),
                        );
                        toast.success("Copied");
                      }}
                    >
                      <Copy /> Copy phone company request
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
              Guests can call{" "}
              <span className="font-semibold text-foreground">{formatAuNumber(aiNumber)}</span>{" "}
              directly to reach your AI receptionist.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
