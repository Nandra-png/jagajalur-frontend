import { describe, expect, it } from "vitest";
import { jamWIB, km, tanggal } from "@/components/kartu/format";

// A card can be issued before the trail strip exists, or by a deployment that does
// not send it. Every one of these values used to throw inside the render and the
// browser replaced the whole card with "This page couldn't load".
describe("card formatting survives missing values", () => {
  it("prints a dash for an unknown distance instead of throwing", () => {
    expect(km(undefined)).toBe("-");
    expect(km(null)).toBe("-");
    expect(km(Number.NaN)).toBe("-");
    expect(km(8.03)).toBe("8,03");
  });

  it("prints a dash for a missing timestamp instead of throwing", () => {
    expect(jamWIB(undefined)).toBe("-");
    expect(jamWIB("")).toBe("-");
    expect(jamWIB("not a date")).toBe("-");
    expect(tanggal(undefined)).toBe("-");
  });

  it("still formats real values", () => {
    expect(jamWIB("2026-12-13T19:13:12.017Z")).toMatch(/^\d{2}\.\d{2}$/);
    expect(tanggal("2026-12-13T19:13:12.017Z")).toContain("2026");
  });
});
