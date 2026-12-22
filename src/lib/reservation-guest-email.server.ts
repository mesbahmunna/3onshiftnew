// Sends reservation confirmation emails to guests when an email address is supplied. Server only.
import { sendTemplateEmail } from "@/lib/email-templates/send-email";
import { formatDateTime } from "@/lib/format";
import { PHONE_PUBLIC_ORIGIN } from "@/lib/phone-rules";

export async function sendGuestBookingEmail(input: {
  reservationId: string;
  reservationNumber: string;
  status: string;
  reservationStart: string;
  partySize: number;
  customerName: string;
  customerEmail: string | null | undefined;
  notes?: string | null;
  seatingArea?: string | null;
  managementToken?: string | undefined;
  source?: string | null;
  restaurant: {
    name: string;
    phone?: string | null;
    timezone: string;
    address_line1?: string | null;
    suburb?: string | null;
    state?: string | null;
  };
}): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  const email = input.customerEmail?.trim() ?? "";
  if (!email || !email.includes("@") || input.source === "test") {
    return { sent: false, skipped: true };
  }

  try {
    const addressParts = [
      input.restaurant.address_line1?.trim(),
      input.restaurant.suburb?.trim(),
      input.restaurant.state?.trim(),
    ].filter(Boolean);

    const manageUrl = input.managementToken
      ? `${PHONE_PUBLIC_ORIGIN}/booking-manage?token=${encodeURIComponent(input.managementToken)}`
      : undefined;

    await sendTemplateEmail("guest-booking", email, {
      templateData: {
        restaurantName: input.restaurant.name,
        restaurantPhone: input.restaurant.phone?.trim() ?? "",
        restaurantAddress: addressParts.join(", "),
        customerName: input.customerName.trim(),
        reservationNumber: input.reservationNumber,
        status: input.status,
        whenText: formatDateTime(input.reservationStart, input.restaurant.timezone),
        partySize: input.partySize,
        seatingArea: input.seatingArea?.trim() ?? "",
        notes: input.notes?.trim() ?? "",
        ...(manageUrl ? { manageUrl } : {}),
      },
      idempotencyKey: `guest-booking-${input.reservationId}-${input.status}-${input.reservationStart}`,
    });
    return { sent: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send guest email";
    console.error("Guest booking email failed:", message);
    return { sent: false, error: message };
  }
}
