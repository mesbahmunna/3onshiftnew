import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PAYMENT_TOKEN_PATTERN } from "@/lib/order-payment-rules";
import { getStripeErrorMessage } from "@/lib/stripe.server";

// Public by design: the customer has no account. The unguessable link in their text is the only key,
// and these return nothing beyond what that text already told them.
const tokenInput = z.object({ token: z.string().regex(PAYMENT_TOKEN_PATTERN) });

export const getOrderPayPage = createServerFn({ method: "GET" })
  .inputValidator((data) => tokenInput.parse(data))
  .handler(async ({ data }) => {
    const { readPayPage } = await import("@/lib/order-payments.server");
    return readPayPage(data.token);
  });

export const startOrderPayment = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenInput.parse(data))
  .handler(async ({ data }): Promise<{ clientSecret: string } | { error: string }> => {
    try {
      const { startOrderCheckout } = await import("@/lib/order-payments.server");
      return { clientSecret: await startOrderCheckout(data.token) };
    } catch (error) {
      return { error: getStripeErrorMessage(error) };
    }
  });
