#!/usr/bin/env node
/**
 * Local CLI simulation helper (PRD §6 & §8: CLI-only, never exposed as a UI button).
 * Usage:
 *   node scripts/sim.mjs reco SMR --radius-km 8
 *   node scripts/sim.mjs level SMR 4
 *   node scripts/sim.mjs stale on|off
 *   node scripts/sim.mjs reset
 */

const baseUrl = process.env.JAGAJALUR_BASE_URL || "http://localhost:3000";
const args = process.argv.slice(2);
const cmd = args[0];

async function run(payload) {
  const res = await fetch(`${baseUrl}/api/dev/sim`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    console.error("Gagal:", data);
    process.exit(1);
  }
  console.log(JSON.stringify(data, null, 2));
}

if (cmd === "reco") {
  const gateId = args[1] || "SMR";
  const rIdx = args.indexOf("--radius-km");
  const radiusKm = rIdx !== -1 ? Number(args[rIdx + 1]) : 8;
  await run({ action: "reco", gateId, radiusKm });
} else if (cmd === "level") {
  const gateId = args[1] || "SMR";
  const level = Number(args[2] || 4);
  await run({ action: "level", gateId, level });
} else if (cmd === "stale") {
  const stale = args[1] !== "off";
  await run({ action: "stale", stale });
} else if (cmd === "reset") {
  await run({ action: "reset" });
} else {
  console.log("Pemakaian:");
  console.log("  node scripts/sim.mjs reco SMR --radius-km 8");
  console.log("  node scripts/sim.mjs level SMR 4");
  console.log("  node scripts/sim.mjs stale on|off");
  console.log("  node scripts/sim.mjs reset");
  process.exit(1);
}
