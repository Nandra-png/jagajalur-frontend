import { describe, expect, it } from "vitest";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("K-1: demo credentials must not live in a client-imported module", () => {
  it("store.ts carries no plaintext password", () => {
    const store = read("src/lib/store.ts");
    expect(store).not.toMatch(/sandi-uji-demo/);
    expect(store).not.toMatch(/const DEMO_USERS/);
  });

  it("credentials live in a server-only module", () => {
    const file = path.join(root, "src/lib/auth/users.server.ts");
    expect(existsSync(file)).toBe(true);
    const src = readFileSync(file, "utf8");
    expect(src.split("\n")[0]).toMatch(/server-only/);
  });

  it("the login form does not pre-fill credentials", () => {
    const form = read("src/app/masuk/LoginForm.tsx");
    expect(form).not.toMatch(/useState\("sandi-uji-demo"\)/);
    expect(form).not.toMatch(/useState\("pengelola\.uji@jagajalur\.test"\)/);
  });

  it("no source file outside the server-only module mentions the demo password", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
          const rel = path.relative(root, full);
          if (rel === path.join("src/lib/auth/users.server.ts")) continue;
          if (readFileSync(full, "utf8").includes("sandi-uji-demo")) {
            offenders.push(rel);
          }
        }
      }
    };
    walk(path.join(root, "src"));
    expect(offenders).toEqual([]);
  });
});
