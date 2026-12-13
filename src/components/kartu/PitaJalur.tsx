import { layoutStripTicks } from '@/lib/format';
import styles from './KartuRombongan.module.css';
import { km } from './format';

type Props = {
  trailKm: number;
  openUntilKm: number | null;
  zone: { fromKm: number; toKm: number } | null;
  pois: { name: string; km: number }[];
};

const pct = (v: number, total: number) => Math.max(0, Math.min(100, (v / total) * 100));

export function PitaJalur({ trailKm, openUntilKm, zone, pois }: Props) {
  // A card that a client refresh merges in can arrive without pois, or without a
  // trail length. Neither should take the whole card down.
  const total = typeof trailKm === 'number' && Number.isFinite(trailKm) ? trailKm : 0;
  const points = Array.isArray(pois) ? pois : [];
  const aria =
    `Jalur ${km(total)} km. ` +
    (openUntilKm != null ? `Dibuka sampai km ${km(openUntilKm)}. ` : 'Tidak ada bagian dibuka. ') +
    (zone ? `Zona km ${km(zone.fromKm)} sampai ${km(zone.toKm)}.` : 'Tanpa zona berjarak.');

  const { ticks, hasSecondRow } = layoutStripTicks({
    pois: points.map((p, idx) => ({ id: `${idx}-${p.name}`, name: p.name, km: p.km })),
    totalKm: total,
    openKm: openUntilKm,
    zoneStartKm: zone ? zone.fromKm : null,
    stripWidthPx: 300,
  });

  const visibleTicks = ticks.filter((t) => t.showLabel !== false);

  return (
    <div className={styles.track} role="img" aria-label={aria}>
      <div className={styles.rail}>
        <span className={styles.trail} />
        {openUntilKm != null && (
          <span className={styles.open} style={{ width: `${pct(openUntilKm, total)}%` }} />
        )}
        {zone && (
          <span className={styles.zone}
            style={{ left: `${pct(zone.fromKm, total)}%`, width: `${pct(zone.toKm - zone.fromKm, total)}%` }} />
        )}
        {ticks.map((t) => (
          <span key={t.id}
            className={`${styles.dot} ${t.isSmallDot ? styles.dotSmall : ''} ${t.position === 'first' ? styles.first : ''} ${t.position === 'last' ? styles.last : ''}`}
            style={{ left: `${t.leftPct}%` }} />
        ))}
        {openUntilKm != null && (
          <span className={styles.end} style={{ left: `${pct(openUntilKm, total)}%` }} title="Batas dibuka" />
        )}
      </div>
      <div className={`${styles.axis} ${hasSecondRow ? styles.axisTwo : ''}`}>
        {visibleTicks.map((t) => (
          <span key={t.id}
            className={`${styles.tick} ${t.row === 1 ? styles.tickRow2 : ''} ${t.position === 'first' ? styles.first : ''} ${t.position === 'last' ? styles.last : ''}`}
            style={{ left: `${t.labelLeftPct ?? t.leftPct}%` }}>
            {t.name}<span>{km(t.km)}</span>
          </span>
        ))}
      </div>
      <div className={styles.key} aria-hidden="true">
        <span><i className={styles.kOpen} />Dibuka</span>
        <span><i className={styles.kZone} />Zona rekomendasi</span>
        <span><i className={styles.kEnd} />Batas dibuka</span>
      </div>
    </div>
  );
}
