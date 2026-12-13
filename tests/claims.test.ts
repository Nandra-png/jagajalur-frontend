import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("K-4: the UI must not claim MAGMA freshness it does not have", () => {
  it("no screen claims a 2-minute MAGMA polling interval", () => {
    const board = read("src/app/papan/[gateId]/GateBoardClient.tsx");
    expect(board).not.toMatch(/dicek tiap 2 menit/);
  });

  it("the store no longer hardcodes a data time as if it were a capture time", () => {
    const store = read("src/lib/store.ts");
    expect(store).not.toMatch(/const dataTimeWib = "12\.58"/);
  });

  it("the store tracks where its data came from", () => {
    const store = read("src/lib/store.ts");
    expect(store).toMatch(/dataSource/);
    expect(store).toMatch(/lastFetchedAtIso/);
  });

  it("the board labels sample data as sample data", () => {
    const board = read("src/app/papan/[gateId]/GateBoardClient.tsx");
    expect(board).toMatch(/bukan data MAGMA|Data contoh/i);
  });
});
