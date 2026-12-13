import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/session";

const SECRET = "x".repeat(32);
const original = process.env.SESSION_SECRET;

describe("K-2: SESSION_SECRET must have no fallback", () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = SECRET;
  });
  afterEach(() => {
    if (original === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = original;
  });

  it("throws when SESSION_SECRET is absent", () => {
    delete process.env.SESSION_SECRET;
    expect(() =>
      createSessionToken({
        email: "a@b.test",
        role: "pengelola",
        orgName: "Uji",
      }),
    ).toThrow(/SESSION_SECRET/);
  });

  it("throws when SESSION_SECRET is shorter than 32 characters", () => {
    process.env.SESSION_SECRET = "terlalu-pendek";
    expect(() =>
      createSessionToken({
        email: "a@b.test",
        role: "pengelola",
        orgName: "Uji",
      }),
    ).toThrow(/SESSION_SECRET/);
  });

  it("round-trips a token when the secret is valid", () => {
    const { token } = createSessionToken({
      email: "a@b.test",
      role: "pengelola",
      orgName: "Uji",
    });
    const user = verifySessionToken(token);
    expect(user?.email).toBe("a@b.test");
  });

  it("rejects a token signed with a different secret", () => {
    const { token } = createSessionToken({
      email: "a@b.test",
      role: "pengelola",
      orgName: "Uji",
    });
    process.env.SESSION_SECRET = "y".repeat(32);
    expect(verifySessionToken(token)).toBeNull();
  });
});
