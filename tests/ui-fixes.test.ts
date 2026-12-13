import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("T-1: a failed trip status change must tell the user", () => {
  const board = read("src/app/papan/[gateId]/GateBoardClient.tsx");
  const body = board.slice(
    board.indexOf("async function handleTripAction"),
    board.indexOf("const hasTrail = board.gate.hasTrail")
  );

  it("redirects to login on 401", () => {
    expect(body).toMatch(/res\.status === 401/);
    expect(body).toMatch(/router\.push/);
  });

  it("surfaces a failure instead of failing silently", () => {
    expect(body).toMatch(/showToast/);
    expect(body).toMatch(/belum berubah|Gagal menandai/);
  });

  it("refreshes the board after a failure so the UI matches the server", () => {
    expect(body).toMatch(/await refreshBoard\(\)/);
  });
});

describe("T-10: the GPX upload button must not show developer notes", () => {
  const board = read("src/app/papan/[gateId]/GateBoardClient.tsx");

  it("no P1 developer message in the board", () => {
    expect(board).not.toMatch(/Fitur P1/);
  });

  it("the upload button opens the GPX upload dialog", () => {
    const idx = board.indexOf("Unggah GPX");
    expect(idx).toBeGreaterThan(-1);
    expect(board.slice(idx - 400, idx)).toMatch(/setGpxDialogOpen\(true\)/);
  });
});

describe("T-11: the SMS label must not imply a message was sent", () => {
  it("no bare \"bisa SMS\" label remains", () => {
    const board = read("src/app/papan/[gateId]/GateBoardClient.tsx");
    expect(board).not.toMatch(/\bbisa SMS\b/);
  });
});

describe("T-8: a simulated level must be visually distinguishable", () => {
  it("StatusGunung accepts a simulated flag", () => {
    const comp = read("src/components/domain/StatusGunung.tsx");
    expect(comp).toMatch(/isSimulated/);
  });

  it("the store tracks levelSimulated", () => {
    const store = read("src/lib/store.ts");
    expect(store).toMatch(/levelSimulated/);
  });

  it("the board passes the flag to StatusGunung", () => {
    const board = read("src/app/papan/[gateId]/GateBoardClient.tsx");
    expect(board).toMatch(/isSimulated=\{board\.gate\.levelSimulated\}/);
  });
});

describe("T-9: sample gates must not claim a fake summit", () => {
  it("extra gates carry no hardcoded [110.0, -7.5] summit", () => {
    const store = read("src/lib/store.ts");
    expect(store).not.toMatch(/summit: \[110\.0, -7\.5\]/);
  });
});

describe("S-8: a booking reference cannot be reused while active", () => {
  it("registerTrip refuses a live duplicate", () => {
    const store = read("src/lib/store.ts");
    const body = store.slice(
      store.indexOf("export function registerTrip"),
      store.indexOf("export function updateTripStatus")
    );
    expect(body).toMatch(/duplicate/);
    expect(body).toMatch(/booking_code/);
  });
});
