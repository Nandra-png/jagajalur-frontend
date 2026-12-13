import type {
  DecisionType,
  GateDecision,
  StripComputation,
  StripTick,
  TrailPoi,
  VolcanoLevel,
  ZoneRecommendation,
} from "./types";

export const OFFICIAL_LEVEL_LABELS: Record<VolcanoLevel, string> = {
  1: "Level I (Normal)",
  2: "Level II (Waspada)",
  3: "Level III (Siaga)",
  4: "Level IV (Awas)",
};

export function formatKm(value: number): string {
  return value.toFixed(2).replace(".", ",");
}

export function formatDateId(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return isoDate;
  }
}

export function formatDateRangeId(startIso: string, endIso: string): string {
  const start = formatDateId(startIso);
  if (!endIso || endIso === startIso) return start;
  return `${start} – ${formatDateId(endIso)}`;
}

export function formatTimeWib(date: Date = new Date()): string {
  try {
    return date
      .toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
        hour12: false,
      })
      .replace(":", ".");
  } catch {
    return "13.00";
  }
}

export function formatTodayIso(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "12";
  const d = parts.find((p) => p.type === "day")?.value ?? "12";
  return `${y}-${m}-${d}`;
}

export function formatDecisionText(
  decision: GateDecision | null,
  pois: TrailPoi[]
): string {
  if (!decision) return "Belum diputuskan";
  if (decision.decision === "buka_penuh") return "Dibuka penuh sampai puncak";
  if (decision.decision === "tutup") return "Ditutup hari ini";
  const poi = pois.find((p) => p.id === decision.openUntilPoiId);
  if (poi) {
    return `Dibuka sampai ${poi.name} (km ${formatKm(poi.km)})`;
  }
  if (decision.openUntilPoiName && decision.openUntilKm !== null) {
    return `Dibuka sampai ${decision.openUntilPoiName} (km ${formatKm(
      decision.openUntilKm
    )})`;
  }
  return "Dibuka sampai titik batas";
}

export function getOpenKm(
  decision: GateDecision | null,
  totalKm: number,
  pois: TrailPoi[]
): number | null {
  if (!decision || decision.decision === "tutup") return null;
  if (decision.decision === "buka_penuh") return totalKm;
  const poi = pois.find((p) => p.id === decision.openUntilPoiId);
  return poi ? poi.km : decision.openUntilKm;
}

export function formatTrailSummarySentence(params: {
  hasTrail: boolean;
  zoneLabel: string;
  hasZoneCut: boolean;
  pois: TrailPoi[];
  totalKm: number;
  poiInZoneIds: string[];
}): string {
  const { hasTrail, zoneLabel, hasZoneCut, pois, totalKm, poiInZoneIds } =
    params;
  if (!hasTrail) {
    return "Status dan rekomendasi tetap tampil. Unggah garis jalur gerbang ini (GPX) agar bagian jalur yang terkena bisa dihitung.";
  }
  if (!hasZoneCut) {
    return "Tidak ada bagian jalur yang bisa dihitung. Hasil kosong bukan berarti tanpa bahaya; baca teks resminya.";
  }

  const mids = pois.filter((p) => p.km > 0 && p.km < totalKm);
  if (mids.length <= 3) {
    return `Dihitung dari ${zoneLabel}. ${mids
      .map(
        (p) =>
          `${p.name} (km ${formatKm(p.km)}) ${
            poiInZoneIds.includes(p.id) ? "ikut masuk zona" : "di luar zona"
          }`
      )
      .join(", ")}.`;
  }

  const inZone = pois.filter((p) => poiInZoneIds.includes(p.id));
  const outZone = pois.filter((p) => !poiInZoneIds.includes(p.id));
  if (inZone.length === 0) {
    return `Dihitung dari ${zoneLabel}. Semua ${pois.length} titik di luar zona.`;
  }

  const firstIn = inZone[0];
  const lastOut = outZone.length > 0 ? outZone[outZone.length - 1] : null;
  return `Dihitung dari ${zoneLabel}. ${inZone.length} dari ${pois.length} titik ikut masuk zona, mulai ${firstIn.name} (km ${formatKm(firstIn.km)}).${
    lastOut
      ? ` Titik terakhir di luar zona: ${lastOut.name} (km ${formatKm(lastOut.km)}).`
      : ""
  }`;
}

export function layoutStripTicks(params: {
  pois: Array<{ id: string; name: string; km: number }>;
  totalKm: number;
  openKm: number | null;
  openUntilPoiId?: string | null;
  zoneStartKm: number | null;
  stripWidthPx?: number;
}): { ticks: StripTick[]; hasSecondRow: boolean } {
  const {
    pois,
    totalKm,
    openKm,
    openUntilPoiId,
    zoneStartKm,
    stripWidthPx = 560,
  } = params;

  if (pois.length === 0 || totalKm <= 0) {
    return { ticks: [], hasSecondRow: false };
  }

  const pct = (km: number) =>
    Math.min(100, Math.max(0, Math.round((km / totalKm) * 1000) / 10));

  const firstInZoneIdx =
    zoneStartKm !== null
      ? pois.findIndex((p) => p.km >= zoneStartKm - 0.001)
      : -1;

  const allowOrdinaryLabels = pois.length <= 6;

  const baseTicks = pois.map((poi, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === pois.length - 1;
    const isOpenBoundary =
      !isFirst &&
      !isLast &&
      ((openUntilPoiId && poi.id === openUntilPoiId) ||
        (openKm !== null && Math.abs(poi.km - openKm) < 0.01));
    const isFirstInZone = !isFirst && !isLast && idx === firstInZoneIdx;

    const priority = isFirst
      ? 0
      : isLast
        ? 1
        : isOpenBoundary
          ? 2
          : isFirstInZone
            ? 3
            : 4;

    const leftPct = pct(poi.km);
    return {
      id: poi.id,
      name: poi.name,
      km: poi.km,
      leftPct,
      position: isFirst
        ? ("first" as const)
        : isLast
          ? ("last" as const)
          : ("middle" as const),
      priority,
      showLabel: false,
      row: 0 as 0 | 1,
      labelLeftPct: leftPct,
      isSmallDot: priority === 4 && !allowOrdinaryLabels,
    };
  });

  const order = baseTicks
    .map((tick, idx) => ({ tick, idx }))
    .filter(({ tick }) => tick.priority < 4 || allowOrdinaryLabels)
    .sort((a, b) => a.tick.priority - b.tick.priority || a.tick.km - b.tick.km);

  const row0: Array<[number, number]> = [];
  const row1: Array<[number, number]> = [];
  const gapPct = (8 / stripWidthPx) * 100;

  const overlaps = (
    placed: Array<[number, number]>,
    start: number,
    end: number
  ) => placed.some(([s, e]) => start < e + gapPct && end > s - gapPct);

  for (const { tick } of order) {
    const labelText = `${tick.name} ${formatKm(tick.km)}`;
    const estPx = labelText.length * 6.8 + 10;
    const wPct = Math.min(48, (estPx / stripWidthPx) * 100);

    let start: number;
    let end: number;
    let labelLeftPct: number;

    if (tick.position === "first") {
      start = 0;
      end = wPct;
      labelLeftPct = 0;
    } else if (tick.position === "last") {
      start = Math.max(0, 100 - wPct);
      end = 100;
      labelLeftPct = 100;
    } else {
      start = Math.min(100 - wPct, Math.max(0, tick.leftPct - wPct / 2));
      end = start + wPct;
      labelLeftPct = Number((start + wPct / 2).toFixed(1));
    }

    if (!overlaps(row0, start, end)) {
      row0.push([start, end]);
      tick.showLabel = true;
      tick.row = 0;
      tick.labelLeftPct = labelLeftPct;
    } else if (!overlaps(row1, start, end)) {
      row1.push([start, end]);
      tick.showLabel = true;
      tick.row = 1;
      tick.labelLeftPct = labelLeftPct;
    } else {
      tick.showLabel = false;
    }
  }

  return { ticks: baseTicks, hasSecondRow: row1.length > 0 };
}

export function computeStrip(
  totalKm: number,
  pois: TrailPoi[],
  decision: GateDecision | null,
  zone: ZoneRecommendation,
  hasTrail = true,
  jalurBerubah = false,
  stripWidthPx = 560
): StripComputation {
  if (!hasTrail || totalKm <= 0) {
    return {
      totalKm: 0,
      openKm: null,
      openPct: 0,
      zoneStartKm: null,
      zoneEndKm: null,
      zoneLeftPct: 0,
      zoneWidthPct: 0,
      hasOverlap: false,
      overlapRange: null,
      note: "Garis jalur gerbang ini belum diunggah.",
      ariaLabel: "Garis jalur belum ada",
      ticks: [],
    };
  }

  const pct = (km: number) =>
    Math.min(100, Math.max(0, Math.round((km / totalKm) * 1000) / 10));

  const openKm = jalurBerubah ? null : getOpenKm(decision, totalKm, pois);
  const openPct = openKm !== null ? pct(openKm) : 0;

  const zoneStartKm = zone.cutKm ? zone.cutKm[0] : null;
  const zoneEndKm = zone.cutKm ? zone.cutKm[1] : null;
  const zoneLeftPct = zoneStartKm !== null ? pct(zoneStartKm) : 0;
  const zoneWidthPct =
    zoneStartKm !== null && zoneEndKm !== null
      ? Math.max(0, pct(zoneEndKm) - pct(zoneStartKm))
      : 0;

  const { ticks, hasSecondRow } = layoutStripTicks({
    pois,
    totalKm,
    openKm,
    openUntilPoiId: jalurBerubah ? null : decision?.openUntilPoiId,
    zoneStartKm,
    stripWidthPx,
  });

  let hasOverlap = false;
  let overlapRange: [number, number] | null = null;
  let note: string;

  if (jalurBerubah) {
    note =
      "Garis jalur baru diunggah, jadi keputusan lama gugur. Buat keputusan baru.";
  } else if (!zone.punya_jarak || zoneStartKm === null || zoneEndKm === null) {
    note =
      "Teks rekomendasi tidak memuat jarak, jadi zona tidak bisa diletakkan di jalur.";
  } else if (openKm === null) {
    note = decision
      ? "Jalur ditutup hari ini."
      : "Belum ada bagian jalur yang dibuka hari ini.";
  } else if (openKm > zoneStartKm) {
    hasOverlap = true;
    const end = Math.min(openKm, zoneEndKm);
    overlapRange = [zoneStartKm, end];
    note = `Bagian yang dibuka beririsan dengan zona: km ${formatKm(
      zoneStartKm
    )}–${formatKm(end)}.`;
  } else {
    const gap = Math.max(0, zoneStartKm - openKm);
    note = `Bagian yang dibuka berakhir di km ${formatKm(openKm)}, ${formatKm(
      gap
    )} km sebelum zona.`;
  }

  const ariaLabel =
    `Jalur ${formatKm(totalKm)} km. ` +
    (openKm !== null
      ? `Dibuka sampai km ${formatKm(openKm)}. `
      : "Tidak ada bagian dibuka. ") +
    (zoneStartKm !== null && zoneEndKm !== null
      ? `Zona km ${formatKm(zoneStartKm)} sampai ${formatKm(zoneEndKm)}.`
      : "Tanpa zona berjarak.");

  return {
    totalKm,
    openKm,
    openPct,
    zoneStartKm,
    zoneEndKm,
    zoneLeftPct,
    zoneWidthPct,
    hasOverlap,
    overlapRange,
    note,
    ariaLabel,
    ticks,
    hasSecondRow,
  };
}

export function decisionOptionLabel(type: DecisionType): string {
  switch (type) {
    case "buka_penuh":
      return "Buka penuh";
    case "buka_sampai":
      return "Buka sampai…";
    case "tutup":
      return "Tutup";
  }
}

export function smsSegmentCount(text: string): number {
  return text.length <= 160 ? 1 : Math.ceil(text.length / 153);
}
