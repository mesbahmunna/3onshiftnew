import * as React from "react";
import { render } from "@react-email/render";
import { TEMPLATES } from "./registry";

// Server-only: reads RESEND_API_KEY. Never import from client components.

const DEFAULT_FROM_NAME = "3onShift";
const DEFAULT_FROM_EMAIL = "noreply@3onshift.com";
const RESEND_API_BASE = "https://api.resend.com";

export type EmailAttachment = {
  filename: string;
  content: Uint8Array | ArrayBuffer | Blob;
  content_type?: string;
};

export type SendTemplateEmailResult =
  | { sent: true; id?: string }
  | { sent: false; reason: "recipient_suppressed" }
  | { sent: false; reason: "scheduled"; id?: string };

export interface SendTemplateEmailOptions {
  templateData?: Record<string, unknown> | undefined;
  /** Dedupes retries of the same logical send; defaults to a random UUID (no dedupe). */
  idempotencyKey?: string | undefined;
  replyTo?: string | undefined;
  attachments?: EmailAttachment[] | undefined;
  sendAt?: Date | string | undefined;
  essential?: boolean | undefined;
}

async function attachmentToBase64(content: Uint8Array | ArrayBuffer | Blob): Promise<string> {
  if (content instanceof Blob) {
    return Buffer.from(await content.arrayBuffer()).toString("base64");
  }
  if (content instanceof ArrayBuffer) {
    return Buffer.from(new Uint8Array(content)).toString("base64");
  }
  return Buffer.from(content).toString("base64");
}

/**
 * Renders a registered template and sends it directly via Resend (`RESEND_API_KEY`).
 */
export async function sendTemplateEmail(
  templateName: string,
  to: string,
  options: SendTemplateEmailOptions = {},
): Promise<SendTemplateEmailResult> {
  const apiKey = process.env["RESEND_API_KEY"]?.trim();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const template = TEMPLATES[templateName];
  if (!template) {
    throw new Error(
      `Template '${templateName}' not found. Available: ${Object.keys(TEMPLATES).join(", ")}`,
    );
  }

  const recipient = template.to || to;
  if (!recipient) {
    throw new Error("Recipient is required (the template defines no fixed recipient)");
  }

  const given: Record<string, unknown> = { ...options };
  for (const name of ["send_at", "scheduledAt", "scheduled_at"]) {
    if (given[name] != null) {
      throw new Error(`Unknown option '${name}': pass the send time as sendAt`);
    }
  }
  const sendAt = options.sendAt instanceof Date ? options.sendAt.toISOString() : options.sendAt;

  const templateData = options.templateData ?? {};
  const element = React.createElement(template.component, templateData);
  const html = await render(element);
  const text = await render(element, { plainText: true });
  const subject =
    typeof template.subject === "function" ? template.subject(templateData) : template.subject;

  const fromName = process.env["EMAIL_FROM_NAME"]?.trim() || DEFAULT_FROM_NAME;
  const fromAddress = process.env["EMAIL_FROM"]?.trim() || DEFAULT_FROM_EMAIL;
  const from = fromAddress.includes("<") ? fromAddress : `${fromName} <${fromAddress}>`;

  const attachments = options.attachments
    ? await Promise.all(
        options.attachments.map(async (item) => ({
          filename: item.filename,
          content: await attachmentToBase64(item.content),
          ...(item.content_type ? { content_type: item.content_type } : {}),
        })),
      )
    : undefined;

  const response = await fetch(`${RESEND_API_BASE}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": options.idempotencyKey || crypto.randomUUID(),
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject,
      html,
      text,
      ...(options.replyTo ? { reply_to: options.replyTo } : {}),
      ...(attachments?.length ? { attachments } : {}),
      ...(sendAt !== undefined ? { scheduled_at: sendAt } : {}),
      tags: [{ name: "template", value: templateName }],
    }),
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`Email send failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }

  const data = (await response.json().catch(() => ({}))) as { id?: string };
  if (sendAt !== undefined) {
    return { sent: false, reason: "scheduled", ...(data.id ? { id: data.id } : {}) };
  }
  return { sent: true, ...(data.id ? { id: data.id } : {}) };
}

/**
 * Cancels a previously scheduled email by its Resend email ID.
 */
export async function cancelTemplateEmail(emailId: string): Promise<{ cancelled: boolean }> {
  const apiKey = process.env["RESEND_API_KEY"]?.trim();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const response = await fetch(`${RESEND_API_BASE}/emails/${encodeURIComponent(emailId)}/cancel`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });
  return { cancelled: response.ok };
}
