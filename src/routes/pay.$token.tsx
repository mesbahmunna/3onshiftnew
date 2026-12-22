import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import { formatAud } from "@/lib/format";
import { PAYMENT_TOKEN_PATTERN } from "@/lib/order-payment-rules";
import { getOrderPayPage, startOrderPayment } from "@/lib/order-payments.functions";
import { getStripe, paymentsEnvironmentOrNull } from "@/lib/stripe";

export const Route = createFileRoute("/pay/$token")({
  head: () => ({
    meta: [
      { title: "Pay for your order | 3onShift" },
      { property: "og:title", content: "Pay for your order | 3onShift" },
      { property: "og:description", content: "Pay securely for your restaurant order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Pay securely for your restaurant order." },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: PayPage,
});

function Notice({
  title,
  children,
  good,
}: {
  title: string;
  children: React.ReactNode;
  good?: boolean;
}) {
  const Icon = good ? CircleCheck : TriangleAlert;
  return (
    <div role="status" className="mt-6 rounded-2xl border bg-card p-6 text-center">
      <Icon
        className={`mx-auto size-10 ${good ? "text-success" : "text-muted-foreground"}`}
        aria-hidden
      />
      <h2 className="mt-3 text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function PayPage() {
  const { token } = Route.useParams();
  const valid = PAYMENT_TOKEN_PATTERN.test(token);
  const page = useQuery({
    queryKey: ["order-pay", token],
    enabled: valid,
    retry: false,
    queryFn: () => getOrderPayPage({ data: { token } }),
  });
  const [formError, setFormError] = useState<string | null>(null);
  // Built once per link: a new object would make Stripe's form start again.
  const checkoutOptions = useMemo(
    () => ({
      fetchClientSecret: async () => {
        const result = await startOrderPayment({ data: { token } });
        if ("error" in result) {
          setFormError(result.error);
          throw new Error(result.error);
        }
        return result.clientSecret;
      },
      onComplete: () => {
        void page.refetch();
      },
    }),
    [token],
  );

  const data = page.data;
  const stripeAccountId = data?.found ? data.stripeAccountId : null;
  const stripePromise = useMemo(() => getStripe(stripeAccountId), [stripeAccountId]);
  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-10">
      {paymentsEnvironmentOrNull() === "sandbox" && (
        <p className="mb-6 rounded-xl border border-warning/40 bg-warning/10 px-4 py-2 text-center text-sm">
          Test mode: no real money is taken on this page.
        </p>
      )}
      {!valid || page.isError || (data && !data.found) ? (
        <Notice title="This payment link is not valid">
          Check the link in your text message, or call the restaurant.
        </Notice>
      ) : !data ? (
        <p className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden /> Loading your order
        </p>
      ) : data.found ? (
        <>
          <p className="text-sm text-muted-foreground">{data.restaurantName}</p>
          <h1 className="mt-1 font-display text-3xl">Order {data.orderNumber}</h1>
          <div className="mt-6 rounded-2xl border bg-card p-5">
            <ul className="space-y-2 text-sm">
              {data.items.map((item, index) => (
                <li key={index} className="flex justify-between gap-4">
                  <span>
                    <strong>{item.quantity}×</strong> {item.name}
                  </span>
                  <span>{formatAud(item.lineTotalCents)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-between border-t pt-4 font-semibold">
              <span>Total ({data.orderType})</span>
              <span>{formatAud(data.totalCents)}</span>
            </div>
          </div>
          {data.state === "paid" && (
            <Notice good title="Payment received">
              Thank you. {data.restaurantName} has been told your order is paid.
            </Notice>
          )}
          {data.state === "refunded" && (
            <Notice title="This payment was refunded">
              Call {data.restaurantName}
              {data.restaurantPhone ? ` on ${data.restaurantPhone}` : ""} if you have a question.
            </Notice>
          )}
          {data.state === "cancelled" && (
            <Notice title="This order was cancelled">
              Nothing has been charged. Call {data.restaurantName}
              {data.restaurantPhone ? ` on ${data.restaurantPhone}` : ""} if this is a mistake.
            </Notice>
          )}
          {data.state === "expired" && (
            <Notice title="This payment link has expired">
              You can still pay the restaurant on{" "}
              {data.orderType === "delivery" ? "delivery" : "pickup"}.
            </Notice>
          )}
          {data.state === "wrong_site" && (
            <Notice title="This link cannot be opened here">
              Please pay the restaurant on {data.orderType === "delivery" ? "delivery" : "pickup"}.
            </Notice>
          )}
          {data.state === "open" &&
            (formError ? (
              <Notice title="The payment form could not be opened">
                {formError} You can still pay the restaurant on{" "}
                {data.orderType === "delivery" ? "delivery" : "pickup"}.
              </Notice>
            ) : (
              <div
                className="mt-6 overflow-hidden rounded-2xl border bg-white"
                data-testid="order-payment-form"
              >
                <EmbeddedCheckoutProvider stripe={stripePromise} options={checkoutOptions}>
                  <EmbeddedCheckout />
                </EmbeddedCheckoutProvider>
              </div>
            ))}
        </>
      ) : null}
    </main>
  );
}
