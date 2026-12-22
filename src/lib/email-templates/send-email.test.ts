import { describe, expect, it } from "vitest";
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
});
