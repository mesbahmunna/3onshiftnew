import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const ENQUIRY_TYPES = [
  "General Enquiry",
  "Sales & Pricing",
  "Product Demonstration",
  "Restaurant Onboarding",
  "Technical Support",
  "Billing & Payments",
  "Multi-Location & Enterprise",
  "Partnerships & Collaboration",
  "Media Enquiry",
  "Feedback & Suggestions",
  "Other",
] as const;

export type EnquiryType = (typeof ENQUIRY_TYPES)[number];

export const ENQUIRY_ROUTING: Record<EnquiryType, string> = {
  "Sales & Pricing": "Sales Pipeline",
  "Product Demonstration": "Demo Booking Pipeline",
  "Restaurant Onboarding": "Onboarding Pipeline",
  "Technical Support": "Support Tickets",
  "Billing & Payments": "Accounts Team",
  "Multi-Location & Enterprise": "Enterprise Sales",
  "Partnerships & Collaboration": "Business Development",
  "General Enquiry": "General Inbox",
  "Media Enquiry": "General Inbox",
  "Feedback & Suggestions": "General Inbox",
  Other: "General Inbox",
};

export const contactInquirySchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name").max(120),
  restaurantName: z.string().trim().max(160).optional(),
  email: z.string().trim().email("Please enter a valid email address").max(200),
  phone: z.string().trim().max(40).optional(),
  country: z.string().trim().min(2, "Please select your country").max(100).optional(),
  enquiryType: z.enum(ENQUIRY_TYPES).optional(),
  interestedServices: z.array(z.string().trim().max(60)).max(10).optional(),
  attachmentName: z.string().trim().max(200).optional(),
  topic: z.enum(["demo", "setup", "multi-venue", "general"]),
  message: z
    .string()
    .trim()
    .min(10, "Please share a short message (at least 10 characters)")
    .max(3000),
});

function generateReferenceId(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const num = 10000 + ((bytes[0] ?? 0) % 90000);
  return `#3OS-${num}`;
}

/**
 * Validates and accepts a public Contact Us / demo request inquiry.
 * Automatically routes the enquiry destination for Roko CRM when `CONTACT_WEBHOOK_URL` is configured.
 */
export const submitContactInquiry = createServerFn({ method: "POST" })
  .inputValidator(contactInquirySchema)
  .handler(async ({ data }) => {
    const referenceId = generateReferenceId();
    const submittedAt = new Date().toISOString();
    const resolvedEnquiryType: EnquiryType =
      data.enquiryType ??
      (data.topic === "demo"
        ? "Product Demonstration"
        : data.topic === "setup"
          ? "Restaurant Onboarding"
          : data.topic === "multi-venue"
            ? "Multi-Location & Enterprise"
            : "General Enquiry");
    const routingDestination = ENQUIRY_ROUTING[resolvedEnquiryType];

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from("contact_inquiries")
      .insert({
        reference_id: referenceId,
        name: data.name,
        restaurant_name: data.restaurantName ?? "",
        email: data.email,
        phone: data.phone ?? "",
        country: data.country ?? "",
        enquiry_type: resolvedEnquiryType,
        routing_destination: routingDestination,
        interested_services: data.interestedServices ?? [],
        attachment_name: data.attachmentName ?? "",
        topic: data.topic,
        message: data.message,
      })
      .select("id")
      .single();
    if (insertErr) {
      throw new Error("Could not save your message right now. Please try again shortly.");
    }

    const webhookUrl = process.env["CONTACT_WEBHOOK_URL"]?.trim();
    if (webhookUrl) {
      try {
        const response = await fetch(webhookUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            event: "contact_inquiry",
            referenceId,
            submittedAt,
            routingDestination,
            enquiryType: resolvedEnquiryType,
            ...data,
          }),
          signal: AbortSignal.timeout(8_000),
        });
        if (response.ok && inserted?.id) {
          await supabaseAdmin
            .from("contact_inquiries")
            .update({ webhook_delivered: true })
            .eq("id", inserted.id);
        }
      } catch (err) {
        console.error("Contact webhook forward failed:", err instanceof Error ? err.message : err);
      }
    }

    try {
      const { data: settings } = await supabaseAdmin
        .from("platform_settings")
        .select("billing_notification_email, smtp_user")
        .eq("id", true)
        .maybeSingle();
      const recipient =
        settings?.billing_notification_email?.trim() ||
        settings?.smtp_user?.trim() ||
        "info@3onshift.com";
      const { sendRawEmail } = await import("@/lib/email-templates/send-email");
      const lines = [
        `Reference: ${referenceId}`,
        `Name: ${data.name}`,
        `Email: ${data.email}`,
        data.phone ? `Phone: ${data.phone}` : null,
        data.restaurantName ? `Restaurant: ${data.restaurantName}` : null,
        data.country ? `Country: ${data.country}` : null,
        `Type: ${resolvedEnquiryType} (${routingDestination})`,
        data.interestedServices?.length
          ? `Interested services: ${data.interestedServices.join(", ")}`
          : null,
        "",
        data.message,
      ].filter((line): line is string => line !== null);

      const escape = (s: string) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

      await sendRawEmail({
        to: recipient,
        replyTo: data.email,
        subject: `[3onShift Contact ${referenceId}] ${resolvedEnquiryType} — ${data.name}`,
        text: lines.join("\n"),
        html: lines.map((line) => (line ? `<p>${escape(line)}</p>` : "<hr />")).join(""),
      });
    } catch (err) {
      console.error(
        "Contact inquiry email notification failed:",
        err instanceof Error ? err.message : err,
      );
    }

    return {
      referenceId,
      submittedAt,
      topic: data.topic,
      enquiryType: resolvedEnquiryType,
      routingDestination,
    };
  });
