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
  const aria =
    `Jalur ${km(trailKm)} km. ` +
    (openUntilKm != null ? `Dibuka sampai km ${km(openUntilKm)}. ` : 'Tidak ada bagian dibuka. ') +
    (zone ? `Zona km ${km(zone.fromKm)} sampai ${km(zone.toKm)}.` : 'Tanpa zona berjarak.');

  return (
    <div className={styles.track} role="img" aria-label={aria}>
      <div className={styles.rail}>
        <span className={styles.trail} />
        {openUntilKm != null && (
          <>
            <span className={styles.open} style={{ width: `${pct(openUntilKm, trailKm)}%` }} />
          </>
        )}
        {zone && (
          <span className={styles.zone}
            style={{ left: `${pct(zone.fromKm, trailKm)}%`, width: `${pct(zone.toKm - zone.fromKm, trailKm)}%` }} />
        )}
        {pois.map((p, i) => (
          <span key={p.name + p.km}
            className={`${styles.dot} ${i === 0 ? styles.first : ''} ${i === pois.length - 1 ? styles.last : ''}`}
            style={{ left: `${pct(p.km, trailKm)}%` }} />
        ))}
        {openUntilKm != null && (
          <span className={styles.end} style={{ left: `${pct(openUntilKm, trailKm)}%` }} title="Batas dibuka" />
        )}
      </div>
      <div className={styles.axis}>
        {pois.map((p, i) => (
          <span key={p.name + p.km}
            className={`${styles.tick} ${i === 0 ? styles.first : ''} ${i === pois.length - 1 ? styles.last : ''}`}
            style={{ left: `${pct(p.km, trailKm)}%` }}>
            {p.name}<span>{km(p.km)}</span>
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
