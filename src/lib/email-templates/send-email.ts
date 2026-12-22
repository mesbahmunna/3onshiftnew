import * as React from "react";
import { render } from "@react-email/render";
import { TEMPLATES } from "./registry";

// Server-only: sends transactional & template emails via Hostinger/custom SMTP
// (env vars or platform_settings), falling back to Resend (`RESEND_API_KEY`).

const DEFAULT_FROM_NAME = "3onShift";
const DEFAULT_FROM_EMAIL = "info@3onshift.com";
const RESEND_API_BASE = "https://api.resend.com";

export type EmailAttachment = {
  filename: string;
  content: Uint8Array | ArrayBuffer | Blob;
  content_type?: string | undefined;
};

export type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromAddress: string;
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
  smtpOverride?: SmtpConfig | undefined;
}

export interface SendRawEmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string | undefined;
  attachments?: EmailAttachment[] | undefined;
  smtpOverride?: SmtpConfig | undefined;
}

async function attachmentToBuffer(content: Uint8Array | ArrayBuffer | Blob): Promise<Buffer> {
  if (content instanceof Blob) {
    return Buffer.from(await content.arrayBuffer());
  }
  if (content instanceof ArrayBuffer) {
    return Buffer.from(new Uint8Array(content));
  }
  return Buffer.from(content);
}

function formatFromHeader(fromAddress: string): string {
  const fromName = process.env["EMAIL_FROM_NAME"]?.trim() || DEFAULT_FROM_NAME;
  const trimmed = fromAddress.trim() || DEFAULT_FROM_EMAIL;
  return trimmed.includes("<") ? trimmed : `${fromName} <${trimmed}>`;
}

/**
 * Resolves SMTP configuration from environment variables first, then `public.platform_settings`.
 */
export async function resolveSmtpConfig(): Promise<SmtpConfig | null> {
  const envHost = process.env["SMTP_HOST"]?.trim();
  const envUser = process.env["SMTP_USER"]?.trim();
  const envPass = process.env["SMTP_PASS"]?.trim();
  const envPort = Number(process.env["SMTP_PORT"] ?? "465");
  const envFrom = process.env["EMAIL_FROM"]?.trim();

  if (envHost && envUser && envPass) {
    return {
      host: envHost,
      port: Number.isFinite(envPort) && envPort > 0 ? envPort : 465,
      user: envUser,
      pass: envPass,
      fromAddress: envFrom || envUser || DEFAULT_FROM_EMAIL,
    };
  }

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("platform_settings")
      .select("smtp_host, smtp_port, smtp_user, smtp_pass, email_from")
      .eq("id", true)
      .maybeSingle();

    const host = data?.smtp_host?.trim() ?? "";
    const user = data?.smtp_user?.trim() ?? "";
    const pass = data?.smtp_pass?.trim() ?? "";
    const port = data?.smtp_port && Number.isFinite(data.smtp_port) ? data.smtp_port : 465;
    const fromAddress = envFrom || data?.email_from?.trim() || user || DEFAULT_FROM_EMAIL;

    if (host && user && pass) {
      return { host, port, user, pass, fromAddress };
    }
  } catch {
    // Allow Resend fallback or explicit caller error when DB is unavailable in tests.
  }

  return null;
}

async function createSmtpTransport(config: SmtpConfig) {
  const mod = await import("nodemailer");
  const nodemailer = mod.default ?? mod;
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    connectionTimeout: 12_000,
    greetingTimeout: 12_000,
    socketTimeout: 15_000,
  });
}

/** Verifies SMTP credentials cleanly without modifying anything on the mail server. */
export async function verifySmtpConnection(config: SmtpConfig): Promise<void> {
  const transporter = await createSmtpTransport(config);
  await transporter.verify();
}

/** Sends one pre-rendered email via SMTP (or Resend fallback if SMTP is not set). */
export async function sendRawEmail(
  options: SendRawEmailOptions,
): Promise<{ sent: true; id?: string }> {
  const smtp = options.smtpOverride ?? (await resolveSmtpConfig());

  if (smtp) {
    const transporter = await createSmtpTransport(smtp);
    const attachments = options.attachments
      ? await Promise.all(
          options.attachments.map(async (item) => ({
            filename: item.filename,
            content: await attachmentToBuffer(item.content),
            ...(item.content_type ? { contentType: item.content_type } : {}),
          })),
        )
      : undefined;

    const info = await transporter.sendMail({
      from: formatFromHeader(smtp.fromAddress),
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
      ...(options.replyTo ? { replyTo: options.replyTo } : {}),
      ...(attachments?.length ? { attachments } : {}),
    });

    return {
      sent: true,
      ...(info.messageId ? { id: info.messageId } : {}),
    };
  }

  const apiKey = process.env["RESEND_API_KEY"]?.trim();
  if (!apiKey) {
    throw new Error(
      "Email sending is not configured (set SMTP credentials in Platform Settings or RESEND_API_KEY).",
    );
  }

  const from = formatFromHeader(process.env["EMAIL_FROM"]?.trim() || DEFAULT_FROM_EMAIL);
  const attachments = options.attachments
    ? await Promise.all(
        options.attachments.map(async (item) => ({
          filename: item.filename,
          content: (await attachmentToBuffer(item.content)).toString("base64"),
          ...(item.content_type ? { content_type: item.content_type } : {}),
        })),
      )
    : undefined;

  const response = await fetch(`${RESEND_API_BASE}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify({
      from,
      to: [options.to],
      subject: options.subject,
      html: options.html,
      text: options.text,
      ...(options.replyTo ? { reply_to: options.replyTo } : {}),
      ...(attachments?.length ? { attachments } : {}),
    }),
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`Email send failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }

  const data = (await response.json().catch(() => ({}))) as { id?: string };
  return { sent: true, ...(data.id ? { id: data.id } : {}) };
}

/**
 * Renders a registered React Email template and sends it via SMTP (`platform_settings` or env)
 * with Resend API fallback.
 */
export async function sendTemplateEmail(
  templateName: string,
  to: string,
  options: SendTemplateEmailOptions = {},
): Promise<SendTemplateEmailResult> {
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

  const smtp = options.smtpOverride ?? (await resolveSmtpConfig());
  if (smtp) {
    return sendRawEmail({
      to: recipient,
      subject,
      html,
      text,
      replyTo: options.replyTo,
      attachments: options.attachments,
      smtpOverride: smtp,
    });
  }

  const apiKey = process.env["RESEND_API_KEY"]?.trim();
  if (!apiKey) {
    throw new Error(
      "Email sending is not configured (set SMTP credentials in Platform Settings or RESEND_API_KEY).",
    );
  }

  const from = formatFromHeader(process.env["EMAIL_FROM"]?.trim() || DEFAULT_FROM_EMAIL);
  const attachments = options.attachments
    ? await Promise.all(
        options.attachments.map(async (item) => ({
          filename: item.filename,
          content: (await attachmentToBuffer(item.content)).toString("base64"),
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
