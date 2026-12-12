// @ts-nocheck
/* what a person may read when something did not work: never a provider's name, an address or an account's state */
import { describe, it, expect } from "vitest";
import { publicError } from "@/lib/public-error";
describe("public errors", () => {
  it("say nothing of who sits under a step", () => {
    const raw = "fal: the account has no balance left, top it up at fal.ai (fal said: User is locked. Reason: Exhausted balance. Top up your balance at fal.ai/dashboard/billing.";
    const p = publicError(raw); expect(p).toBe("a service Promis uses is busy right now");
    for (const m of ["Tripo did not take the model (bad image)", "anthropic overloaded_error at https://api.anthropic.com/v1", "World Labs refused the world", "claude-opus returned nothing"]) { const t = publicError(m); expect(t).not.toMatch(/tripo|fal|anthropic|claude|world labs|https?:/i); }
    expect(publicError("the request timed out after 120 s")).toBe("it took too long");
  });
});
