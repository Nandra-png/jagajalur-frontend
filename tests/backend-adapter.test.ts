import { describe, expect, it } from "vitest";
import {
  adaptBoard,
  adaptCard,
  adaptGateSummaries,
  jamWib,
  levelFromLabel,
  splitRecommendation,
  tanggalId,
  type WireGateBoard,
} from "@/lib/backend/adapt";

/**
 * The adapter is the only place the API's snake_case payload becomes the shapes
 * the screens render. These tests pin the mapping against the payload the API
 * actually returns (see the sample below, copied from a live board response).
 */

const board: WireGateBoard = {
  gate: {
    id: 1,
    name: "Gerbang uji utara",
    volcano_code: "SMR",
    level: 3,
    level_label: "Level III (Siaga)",
    is_stale: true,
    stale_after: "2026-12-10T15:05:03.000Z",
    data_fetched_at: "2026-12-10T14:59:03.000Z",
  },
  rekomendasi: {
    text: "Rekomendasi\n1. Tidak melakukan aktivitas apapun di sektor tenggara.\n2. Masyarakat dilarang bermalam di kawah.",
    noticenumber: "202612101200",
    tanggal: "2026-12-09T17:00:00.000Z",
    punya_jarak: true,
  },
  zona: { id: 4, geojson: { type: "MultiPolygon", coordinates: [] } },
  jalur: {
    id: 1,
    name: "Jalur uji ke puncak",
    length_km: 13.01,
    geojson: {
      type: "LineString",
      coordinates: [
        [112.94, -7.995],
        [112.917, -8.05],
        [112.92, -8.108],
      ],
    },
    poi: [
      { id: 1, name: "Ranu Kumbolo", km: 6.59, geojson: { type: "Point", coordinates: [112.917, -8.05] } },
      { id: 2, name: "Puncak", km: 13.01, geojson: { type: "Point", coordinates: [112.92, -8.108] } },
    ],
  },
  potongan: [
    {
      part_id: 4,
      kind: "radius",
      label: "radius 5 km",
      noticenumber: "202612101200",
      from_km: 8.03,
      to_km: 13.01,
      length_km: 4.98,
      geojson: { type: "LineString", coordinates: [] },
    },
  ],
  keputusan: {
    id: 6,
    decision: "buka_sampai",
    zone_id: 4,
    level_seen: 3,
    open_until_poi_id: 2,
    checked_at: "2026-12-13T08:08:09.887Z",
  },
  perlu_diperiksa: false,
  rombongan_aktif: [
    { id: 2, booking_ref: "TOUR-1", group_size: 4, status: "naik", bisa_sms: true },
  ],
  alert_belum_konfirmasi: [],
  data_time: [{ route: "volcano/var", last_ok_at: "2026-12-10T14:59:03.000Z" }],
  atribusi: "Sumber: MAGMA Indonesia, PVMBG · JagaJalur bukan kanal peringatan resmi PVMBG",
};

describe("adaptBoard", () => {
  it("maps the recommendation verbatim, split per numbered point", () => {
    const out = adaptBoard(board);
    expect(out.rekomendasi.varNumber).toBe("202612101200");
    expect(out.rekomendasi.lines).toHaveLength(3);
    expect(out.rekomendasi.lines[0]).toBe("Rekomendasi");
    expect(out.rekomendasi.lines[1]).toContain("Tidak melakukan aktivitas apapun");
    // The wording is never rewritten, only split.
    expect(out.rekomendasi.lines.join(" ")).toContain("dilarang bermalam di kawah");
  });

  it("keeps the cut in kilometres exactly as the API computed it", () => {
    const out = adaptBoard(board);
    expect(out.rekomendasi.cutKm).toEqual([8.03, 13.01]);
    expect(out.trailCheck.cutRangeLabel).toBe("km 8,03–13,01");
    expect(out.trailCheck.hasZoneDistance).toBe(true);
    expect(out.rekomendasi.radiusKm).toBe(5);
  });

  it("turns the stored decision into the board's decision shape", () => {
    const out = adaptBoard(board);
    expect(out.decision?.decision).toBe("buka_sampai");
    expect(out.decision?.openUntilPoiName).toBe("Puncak");
    expect(out.decision?.openUntilKm).toBe(13.01);
    expect(out.decision?.zoneId).toBe("4");
    expect(out.decisionText).toContain("Puncak");
  });

  it("carries the level label the API sent, not a locally invented one", () => {
    const out = adaptBoard(board);
    expect(out.gate.level).toBe(3);
    expect(out.gate.levelLabel).toBe("Level III (Siaga)");
    // Anything the API serves came from ingested MAGMA snapshots.
    expect(out.dataSource).toBe("magma");
  });

  it("reports staleness with the data time, never as fresh", () => {
    const out = adaptBoard(board);
    expect(out.is_stale).toBe(true);
    expect(out.staleSinceWib).toBe("21.59"); // 14:59Z in Jakarta
  });

  it("maps active trips without inventing dates", () => {
    const out = adaptBoard(board);
    expect(out.trips).toHaveLength(1);
    expect(out.trips[0].bookingCode).toBe("TOUR-1");
    expect(out.trips[0].status).toBe("naik");
    expect(out.trips[0].bisa_sms).toBe(true);
  });

  it("keeps the gate usable when the API has no recommendation at all", () => {
    const out = adaptBoard({
      ...board,
      rekomendasi: null,
      zona: null,
      potongan: [],
    });
    expect(out.rekomendasi.lines).toEqual([]);
    expect(out.rekomendasi.punya_jarak).toBe(false);
    expect(out.trailCheck.hasZoneDistance).toBe(false);
  });

  it("asks for a re-check when the API says so, with a reason", () => {
    const out = adaptBoard({ ...board, perlu_diperiksa: true, keputusan: null });
    expect(out.perlu_diperiksa).toBe(true);
    expect(out.needReason).toBe("Belum ada keputusan hari ini.");
  });
});

describe("adaptGateSummaries", () => {
  it("maps the gate list including the pending flag", () => {
    const out = adaptGateSummaries([
      {
        id: 1,
        name: "Gerbang uji utara",
        volcano_code: "SMR",
        volcano_name: "Semeru",
        province: "Jawa Timur",
        level: 3,
        level_label: "Level III (Siaga)",
        is_stale: true,
        needs_check: false,
        active_trip_count: 1,
        has_trail: true,
      },
    ]);
    expect(out[0].id).toBe("1");
    expect(out[0].volcanoName).toBe("Semeru");
    expect(out[0].province).toBe("Jawa Timur");
    expect(out[0].activeTripCount).toBe(1);
    expect(out[0].needs_check).toBe(false);
  });
});

describe("adaptCard", () => {
  it("reads the frozen card content the API stored", () => {
    const card = adaptCard(
      "ABCDEFGHIJ",
      {
        gerbang: "Gerbang uji utara",
        gunung: "SMR",
        status_label: "Level III (Siaga)",
        rekomendasi: {
          text: "1. Tidak melakukan aktivitas apapun.",
          noticenumber: "202612101200",
          tanggal: "2026-12-09T17:00:00.000Z",
        },
        keputusan: "buka_sampai",
        buka_sampai: "Puncak",
        diputuskan_pada: "2026-12-13T08:08:09.887Z",
        rombongan: {
          booking_ref: "TOUR-1",
          jumlah: 4,
          mulai: "2026-12-13",
          selesai: "2026-12-14",
        },
      },
      "deadbeef",
      "2026-12-13T08:08:09.887Z"
    );
    expect(card?.code).toBe("ABCDEFGHIJ");
    expect(card?.level).toBe(3);
    expect(card?.decisionType).toBe("buka_sampai");
    expect(card?.decisionText).toBe("Dibuka sampai Puncak");
    expect(card?.bookingCode).toBe("TOUR-1");
    expect(card?.size).toBe(4);
    expect(card?.contentHash).toBe("deadbeef");
  });

  it("returns null when the payload has no recommendation", () => {
    expect(adaptCard("ABCDEFGHIJ", {}, "x", "2026-12-13T00:00:00Z")).toBeNull();
  });
});

describe("helpers", () => {
  it("prints Jakarta time the way the screens do", () => {
    expect(jamWib("2026-12-13T08:08:09.887Z")).toBe("15.08");
    expect(jamWib(null)).toBe("--.--");
    expect(jamWib("bukan tanggal")).toBe("--.--");
  });

  it("prints an Indonesian date", () => {
    expect(tanggalId("2026-12-09T17:00:00.000Z")).toBe("10 Desember 2026");
    expect(tanggalId(null)).toBe("-");
  });

  it("reads the level from the official label", () => {
    expect(levelFromLabel("Level IV (Awas)")).toBe(4);
    expect(levelFromLabel("Level II (Waspada)")).toBe(2);
    expect(levelFromLabel("")).toBe(1);
  });

  it("splits a recommendation without rewriting it", () => {
    const text = "1. Pertama.\n2. Kedua.\n3. Ketiga.";
    expect(splitRecommendation(text)).toEqual(["1. Pertama.", "2. Kedua.", "3. Ketiga."]);
    expect(splitRecommendation("")).toEqual([]);
    expect(splitRecommendation("Satu kalimat saja.")).toEqual(["Satu kalimat saja."]);
  });
});
