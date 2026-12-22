import { render } from "@react-email/render";
import * as React from "react";
import { describe, expect, it } from "vitest";
import { TEMPLATES } from "./registry";
import { sendTemplateEmail } from "./send-email";

describe("email sending validation", () => {
  it("rejects unknown templates before touching SMTP", async () => {
    await expect(sendTemplateEmail("missing-template", "test@example.com")).rejects.toThrow(
      "Template 'missing-template' not found",
    );
  });

  it("rejects missing recipients", async () => {
    await expect(sendTemplateEmail("team-alert", "")).rejects.toThrow("Recipient is required");
  });

  it("rejects snake_case schedule keys", async () => {
    await expect(
      sendTemplateEmail("team-alert", "test@example.com", {
        // @ts-expect-error verifying runtime safeguard for legacy field name
        scheduled_at: "2026-12-31T00:00:00Z",
      }),
    ).rejects.toThrow("Unknown option 'scheduled_at'");
  });

  it("renders guest-booking templates cleanly for all booking lifecycle states", async () => {
    const entry = TEMPLATES["guest-booking"]!;
    for (const status of ["confirmed", "pending", "rejected", "cancelled", "rescheduled"]) {
      const data = {
        ...entry.previewData,
        status,
      };
      const html = await render(React.createElement(entry.component, data));
      expect(html.length).toBeGreaterThan(500);
      if (status === "rejected" || status === "cancelled") {
        expect(html).not.toContain("Manage or cancel booking");
      } else {
        expect(html).toContain("Manage or cancel booking");
      }
    }
  });
});
