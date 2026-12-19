import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ access: vi.fn(), audit: vi.fn(), update: vi.fn(), read: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/finance.server", () => ({ readBalance: vi.fn() }));
vi.mock("@/lib/twilio.server", () => ({ listOwnedNumbers: vi.fn(), phoneProviderReady: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate: { parse: (value: unknown) => unknown };
    const chain = {
      middleware: () => chain,
      inputValidator: (schema: typeof validate) => { validate = schema; return chain; },
      handler: (handler: (input: unknown) => unknown) => ({
        execute: async (data: unknown) => handler({ data: validate.parse(data), context: { userId: "admin-id" } }),
      }),
    };
    return chain;
  },
}));
vi.mock("@/lib/admin-audit.server", () => ({ requireAdminAccess: mocks.access, recordAdminAction: mocks.audit, userEmail: vi.fn() }));

import { saveSharedAiInstructions } from "./admin-settings.functions";
const save = saveSharedAiInstructions as unknown as { execute: (data: unknown) => Promise<unknown> };

describe("shared AI instruction saves", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.read.mockResolvedValue({ data: { shared_ai_instructions: "" }, error: null });
    mocks.update.mockResolvedValue({ error: null });
    mocks.access.mockResolvedValue({ db: { from: () => ({
      select: () => ({ eq: () => ({ single: mocks.read }) }),
      update: (patch: unknown) => { mocks.update(patch); return { eq: async () => ({ error: null }) }; },
    }) } });
  });

  it("saves only the shared guidance after the full-admin check and records history", async () => {
    await save.execute({ instructions: "  Ask one question at a time.  " });
    expect(mocks.access).toHaveBeenCalledWith("admin-id", "platform_settings");
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ shared_ai_instructions: "Ask one question at a time.", updated_by: "admin-id" }));
    expect(mocks.update.mock.calls[0]?.[0]).not.toHaveProperty("agent_prompt");
    expect(mocks.audit).toHaveBeenCalledWith(expect.anything(), "admin-id", expect.objectContaining({ action: "platform.settings", label: "Shared AI instructions" }));
  });

  it("refuses a caller without full-admin permission before reading or writing settings", async () => {
    mocks.access.mockRejectedValue(new Error("Only a full admin can do this."));
    await expect(save.execute({ instructions: "New guidance" })).rejects.toThrow("Only a full admin");
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("allows clearing shared instructions without changing local prompts", async () => {
    mocks.read.mockResolvedValue({ data: { shared_ai_instructions: "Old shared guidance" }, error: null });
    await save.execute({ instructions: "" });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ shared_ai_instructions: "" }));
    expect(mocks.audit).toHaveBeenCalledOnce();
  });

  it("rejects guidance longer than 6,000 characters before checking access or saving", async () => {
    await expect(save.execute({ instructions: "x".repeat(6001) })).rejects.toThrow();
    expect(mocks.access).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});