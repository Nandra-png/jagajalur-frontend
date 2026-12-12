'use client';
import styles from './KartuRombongan.module.css';
import type { KartuData } from './types';
import { km, jamWIB } from './format';
import { PitaJalur } from './PitaJalur';
import { useTilt } from './useTilt';

// Kartu bergaya tiket. Murni tampilan: data beku dari server/IndexedDB.
export function KartuRombongan({ data }: { data: KartuData }) {
  const { ref, handlers } = useTilt<HTMLDivElement>(7);
  const levelDot = styles[`l${data.level}` as 'l1'];

  return (
    <div ref={ref} className={styles.tilt} {...handlers}>
      <article className={styles.pass} aria-labelledby="kartu-keputusan">
        <header className={styles.top}>
          <svg className={styles.topo} viewBox="0 0 200 120" aria-hidden="true">
            <path d="M120 120c10-30 40-38 80-34M95 120c8-44 52-58 105-52M70 120c6-58 64-80 130-72M48 120c4-72 76-102 152-92M30 120c2-84 86-122 170-110" />
          </svg>
          <div className={styles.row1}>
            <span className={styles.brand}>
              <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 25 13.5 10l4.5 7 3-4L27 25z" fill="#fff" /></svg>
              Kartu Rombongan
            </span>
            <span className={styles.code} translate="no">{data.code}</span>
          </div>
          <p className={styles.gate}>{data.gateName}<br /><b>{data.volcano}</b></p>
          <span className={styles.level}><span className={`${styles.dotLv} ${levelDot}`} aria-hidden="true" />{data.levelLabel}</span>
        </header>

        <div className={styles.body}>
          <p className={styles.label}>Keputusan gerbang</p>
          <h1 id="kartu-keputusan" className={styles.decision}>
            {data.decisionText}
            {data.decisionType === 'buka_sampai' && data.openUntilKm != null && (
              <> <span className={styles.kmChip}>km {km(data.openUntilKm)}</span></>
            )}
          </h1>
          <PitaJalur trailKm={data.trailKm} openUntilKm={data.openUntilKm} zone={data.zone} pois={data.pois} />
        </div>

        <div className={styles.cut} aria-hidden="true" />

        <dl className={styles.grid}>
          <div><dt>Rombongan</dt><dd translate="no">{data.tripCode}</dd></div>
          <div><dt>Jumlah</dt><dd>{data.groupSize} orang</dd></div>
          <div><dt>Data per</dt><dd>{jamWIB(data.dataAt)} WIB</dd></div>
          <div><dt>Kontak darurat</dt><dd>{data.emergencyContact ?? '—'}</dd></div>
        </dl>

        <details className={styles.reco}>
          <summary>
            <span>Rekomendasi resmi<span className={styles.var} translate="no">VAR {data.varNo}</span></span>
          </summary>
          <p translate="no">{data.recoText}</p>
        </details>

        <footer className={styles.foot}>
          <span>SHA-256</span><span className={styles.hash} translate="no">{data.contentHash}</span>
        </footer>
      </article>
    </div>
  );
}
