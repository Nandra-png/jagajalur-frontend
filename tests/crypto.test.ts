import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { encryptPhone } from "@/lib/crypto";

const originalEnc = process.env.PHONE_ENC_KEY;
const originalHmac = process.env.PHONE_HMAC_KEY;

describe("K-3: phone encryption keys must have no fallback", () => {
  beforeEach(() => {
    process.env.PHONE_ENC_KEY = "e".repeat(32);
    process.env.PHONE_HMAC_KEY = "h".repeat(32);
  });
  afterEach(() => {
    if (originalEnc === undefined) delete process.env.PHONE_ENC_KEY;
    else process.env.PHONE_ENC_KEY = originalEnc;
    if (originalHmac === undefined) delete process.env.PHONE_HMAC_KEY;
    else process.env.PHONE_HMAC_KEY = originalHmac;
  });

  it("throws when PHONE_ENC_KEY is absent", () => {
    delete process.env.PHONE_ENC_KEY;
    expect(() => encryptPhone("+628123456789")).toThrow(/PHONE_ENC_KEY/);
  });

  it("throws when PHONE_HMAC_KEY is absent", () => {
    delete process.env.PHONE_HMAC_KEY;
    expect(() => encryptPhone("+628123456789")).toThrow(/PHONE_HMAC_KEY/);
  });

  it("produces a ciphertext and an HMAC when both keys are set", () => {
    const out = encryptPhone("+628123456789");
    expect(out.ciphertext).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(out.hmac).toMatch(/^[0-9a-f]{64}$/);
  });

  it("gives a different ciphertext for the same input (random IV)", () => {
    const a = encryptPhone("+628123456789");
    const b = encryptPhone("+628123456789");
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(a.hmac).toBe(b.hmac);
  });
});
