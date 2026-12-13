"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { GateSummary } from "@/lib/types";
import styles from "./PilihGerbang.module.css";

type FilterKey = "semua" | "periksa" | "level2" | "rombongan";

const FILTER_LABELS: Record<FilterKey, string> = {
  semua: "Semua",
  periksa: "Perlu diperiksa",
  level2: "Level II ke atas",
  rombongan: "Ada rombongan",
};

const FILTER_ORDER: FilterKey[] = ["semua", "periksa", "level2", "rombongan"];
const RECENT_STORAGE_KEY = "jagajalur:recent-gates:v1";
const DEFAULT_RECENT = ["SMR", "MRP", "AGU"];

function loadRecentIds(): string[] {
  if (typeof window === "undefined") return DEFAULT_RECENT;
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return DEFAULT_RECENT;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
      return parsed.slice(0, 3);
    }
    return DEFAULT_RECENT;
  } catch {
    return DEFAULT_RECENT;
  }
}

function persistRecentIds(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      RECENT_STORAGE_KEY,
      JSON.stringify(ids.slice(0, 3))
    );
  } catch {
    // Non-fatal in private browsing
  }
}

function matchesFilter(gate: GateSummary, filter: FilterKey): boolean {
  switch (filter) {
    case "semua":
      return true;
    case "periksa":
      return gate.needs_check;
    case "level2":
      return gate.level >= 2;
    case "rombongan":
      return gate.activeTripCount > 0;
  }
}

function matchesQuery(gate: GateSummary, queryNorm: string): boolean {
  if (!queryNorm) return true;
  const hay = `${gate.volcanoName} ${gate.gateName} ${gate.gateShort} ${gate.province} ${gate.id}`.toLowerCase();
  return hay.includes(queryNorm);
}

export interface PilihGerbangProps {
  gates: GateSummary[];
  activeGateId: string;
  routePrefix: "/papan" | "/rombongan";
}

export function PilihGerbang({
  gates,
  activeGateId,
  routePrefix,
}: PilihGerbangProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("semua");
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentIds());

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const kbNavRef = useRef(false);

  const currentGate =
    gates.find((g) => g.id === activeGateId) ?? gates[0] ?? null;

  const needCount = useMemo(
    () => gates.filter((g) => g.needs_check).length,
    [gates]
  );

  const queryNorm = query.trim().toLowerCase();

  const chipCounts = useMemo(() => {
    const counts: Record<FilterKey, number> = {
      semua: 0,
      periksa: 0,
      level2: 0,
      rombongan: 0,
    };
    for (const g of gates) {
      if (!matchesQuery(g, queryNorm)) continue;
      counts.semua += 1;
      if (g.needs_check) counts.periksa += 1;
      if (g.level >= 2) counts.level2 += 1;
      if (g.activeTripCount > 0) counts.rombongan += 1;
    }
    return counts;
  }, [gates, queryNorm]);

  const { sections, flatGates } = useMemo(() => {
    const byLevel = (a: GateSummary, b: GateSummary) =>
      b.level - a.level ||
      a.volcanoName.localeCompare(b.volcanoName) ||
      a.gateShort.localeCompare(b.gateShort);

    const hits = gates
      .filter((g) => matchesQuery(g, queryNorm) && matchesFilter(g, filter))
      .sort(byLevel);

    const showRecent = !queryNorm && filter === "semua";
    const byId = new Map(gates.map((g) => [g.id, g]));
    const recentList = showRecent
      ? recentIds
          .map((id) => byId.get(id))
          .filter((g): g is GateSummary => Boolean(g))
      : [];

    const rawSections: Array<{ title: string; items: GateSummary[] }> = [];
    if (recentList.length > 0) {
      rawSections.push({ title: "Terakhir dibuka", items: recentList });
    }
    if (hits.length > 0) {
      rawSections.push({
        title: showRecent
          ? "Semua gerbang · level tertinggi dulu"
          : `${hits.length} hasil`,
        items: hits,
      });
    }

    const flat: GateSummary[] = [];
    const built = rawSections.map((sec) => ({
      title: sec.title,
      rows: sec.items.map((gate) => {
        const index = flat.length;
        flat.push(gate);
        return { gate, index, optionId: `gopt-${index}` };
      }),
    }));

    return { sections: built, flatGates: flat };
  }, [gates, queryNorm, filter, recentIds]);

  const clampedIndex = Math.min(
    activeIndex,
    Math.max(0, flatGates.length - 1)
  );
  const activeOptionId =
    flatGates.length > 0 ? `gopt-${clampedIndex}` : undefined;

  // Track open/close transitions directly via ref (CHANGELOG #7)
  useEffect(() => {
    if (open !== wasOpenRef.current) {
      wasOpenRef.current = open;
      const target = open ? searchRef.current : triggerRef.current;
      target?.focus();
    }
  }, [open]);

  // Global Escape handler while open
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        setQuery("");
        setActiveIndex(0);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // aria-modal only tells the truth if focus actually stays inside the dialog.
  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const FOCUSABLE =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE)
      ).filter(
        (el: HTMLElement) =>
          el.offsetParent !== null || el === document.activeElement
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (e.shiftKey && (active === first || !dialog.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    dialog.addEventListener("keydown", onKeyDown);
    return () => dialog.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Scroll keyboard-highlighted option into view
  useEffect(() => {
    if (!open || !kbNavRef.current) return;
    kbNavRef.current = false;
    const el = document.getElementById(`gopt-${clampedIndex}`);
    el?.scrollIntoView({ block: "nearest" });
  }, [open, clampedIndex]);

  function openPicker() {
    setActiveIndex(0);
    setOpen(true);
  }

  function closePicker() {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  }

  function selectGate(gateId: string) {
    const nextRecent = [
      gateId,
      ...recentIds.filter((x) => x !== gateId),
    ].slice(0, 3);
    setRecentIds(nextRecent);
    persistRecentIds(nextRecent);
    closePicker();
    if (gateId !== activeGateId) {
      router.push(`${routePrefix}/${gateId}`);
    }
  }

  function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      kbNavRef.current = true;
      setActiveIndex(Math.min(clampedIndex + 1, Math.max(0, flatGates.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      kbNavRef.current = true;
      setActiveIndex(Math.max(clampedIndex - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = flatGates[clampedIndex];
      if (target) {
        selectGate(target.id);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closePicker();
    }
  }

  const triggerDotClass = currentGate
    ? currentGate.isStale
      ? styles.stale
      : styles[`l${currentGate.level}`]
    : styles.stale;

  const filterNote =
    filter === "semua" ? "" : ` di saringan “${FILTER_LABELS[filter]}”`;

  return (
    <>
      <div className={styles.leftGroup}>
        <button
          ref={triggerRef}
          type="button"
          id="jj-gtrig"
          className={styles.trigger}
          onClick={openPicker}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <span
            className={`${styles.dot} ${triggerDotClass}`}
            aria-hidden="true"
          />
          <span className={styles.triggerText}>
            <strong className={styles.triggerName}>
              {currentGate?.volcanoName ?? "Pilih gerbang"}
            </strong>
            <span className={styles.triggerSub}>
              {currentGate
                ? `${currentGate.gateShort} · ${currentGate.province}`
                : "Pilih gerbang pendakian"}
            </span>
          </span>
          <ChevronDown
            size={18}
            strokeWidth={2}
            className={styles.chev}
            aria-hidden="true"
          />
        </button>

        <span className={styles.summary}>
          {gates.length} gerbang ·{" "}
          <strong className={styles.summaryNeed}>
            {needCount} perlu diperiksa
          </strong>
        </span>
      </div>

      {open ? (
        <>
          <div
            className={styles.scrim}
            onClick={closePicker}
            aria-hidden="true"
          />
          <div
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pk-heading"
            ref={dialogRef}
          >
            <div className={styles.head}>
              <span className={styles.grab} aria-hidden="true" />
              <div className={styles.headRow}>
                <h2 id="pk-heading">Pilih gerbang</h2>
                <Button variant="mini" onClick={closePicker}>
                  Tutup
                </Button>
              </div>

              <div className={styles.searchWrap}>
                <Search
                  size={18}
                  strokeWidth={2}
                  className={styles.searchIcon}
                  aria-hidden="true"
                />
                <input
                  ref={searchRef}
                  id="jj-gq"
                  className={styles.searchInput}
                  type="search"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls="jj-glist"
                  aria-autocomplete="list"
                  aria-activedescendant={activeOptionId}
                  aria-label="Cari gerbang"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Cari gunung, gerbang, atau provinsi…"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                />
              </div>

              <div
                className={styles.filters}
                role="group"
                aria-label="Saring gerbang"
              >
                {FILTER_ORDER.map((key) => {
                  const active = filter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={[
                        styles.chip,
                        active ? styles.chipActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      aria-pressed={active}
                      onClick={() => {
                        setFilter(key);
                        setActiveIndex(0);
                      }}
                    >
                      {FILTER_LABELS[key]}{" "}
                      <span className={styles.chipCount}>
                        {chipCounts[key]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className={styles.list}
              id="jj-glist"
              role="listbox"
              aria-label="Daftar gerbang"
            >
              {sections.map((section) => (
                <div
                  key={section.title}
                  role="group"
                  aria-label={section.title}
                >
                  <p className={styles.secTitle}>{section.title}</p>
                  {section.rows.map(({ gate, index, optionId }) => {
                    const isSelected = gate.id === activeGateId;
                    const isActive = index === clampedIndex;
                    const dotClass = gate.isStale
                      ? styles.stale
                      : styles[`l${gate.level}`];

                    return (
                      <button
                        key={`${section.title}-${gate.id}`}
                        type="button"
                        role="option"
                        id={optionId}
                        aria-selected={isSelected}
                        className={[
                          styles.row,
                          isActive ? styles.rowActive : "",
                          isSelected ? styles.rowSelected : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onClick={() => selectGate(gate.id)}
                        onMouseMove={() => {
                          if (activeIndex !== index) setActiveIndex(index);
                        }}
                      >
                        <span
                          className={`${styles.dot} ${dotClass}`}
                          aria-hidden="true"
                        />
                        <span className={styles.rowMain}>
                          <strong className={styles.rowTitle}>
                            {gate.volcanoName}
                            {gate.isSample ? (
                              <span className={styles.ujiTag}>uji</span>
                            ) : null}
                          </strong>
                          <span className={styles.rowSub}>
                            {gate.gateShort} · {gate.province}
                          </span>
                        </span>
                        <span className={styles.rowSide}>
                          <span>{gate.levelLabel}</span>
                          {gate.needs_check ? (
                            <span className={styles.needBadge}>periksa</span>
                          ) : null}
                          {gate.activeTripCount > 0 ? (
                            <span>{gate.activeTripCount} rombongan</span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}

              {flatGates.length === 0 ? (
                <div className={styles.empty}>
                  <p>
                    Tidak ada gerbang yang cocok dengan “{query}”{filterNote}.
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setQuery("");
                      setFilter("semua");
                      setActiveIndex(0);
                      searchRef.current?.focus();
                    }}
                  >
                    Hapus pencarian dan saringan
                  </Button>
                </div>
              ) : null}
            </div>

            <div className={styles.foot}>
              <span className={styles.keysHint}>
                ↑ ↓ pilih · Enter buka · Esc tutup
              </span>
              <span>
                <span className={styles.ujiTag}>uji</span> = data contoh untuk
                tampilan
              </span>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
