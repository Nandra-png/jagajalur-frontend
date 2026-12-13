import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("K-5: placeholder text must be marked as simulated", () => {
  it("extra gates no longer present placeholder text as an official recommendation", () => {
    const store = read("src/lib/store.ts");
    expect(store).not.toMatch(/Teks rekomendasi resmi \$\{volcano\} dari laporan MAGMA/);
  });

  it("extra gates are flagged simulated", () => {
    const store = read("src/lib/store.ts");
    const block = store.slice(store.indexOf("for (const [code, volcano, gateLabel"));
    expect(block.slice(0, 1400)).toMatch(/isSimulated:\s*true/);
  });
});
