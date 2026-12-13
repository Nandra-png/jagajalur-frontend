'use client';
import { useEffect, useRef } from 'react';
import { PetaJalur as Mesin } from './peta-engine';
import type { PetaData } from './peta-engine';

/**
 * Peta jalur 3D/2D JagaJalur. Tanpa WebGL dan tanpa jaringan: medan digambar di <canvas>.
 * Pakai di /papan/[gateId]: <PetaJalurCard data={petaData} />
 */
export default function PetaJalurCard({ data, sektor }: { data: PetaData; sektor?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const mesin = useRef<Mesin | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const m = new Mesin(ref.current, data);
    mesin.current = m;
    return () => { m.destroy(); mesin.current = null; };
    // mesin dibuat sekali; perubahan data lewat setData di efek berikutnya
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { mesin.current?.setData(data); }, [data]);

  return (
    <div className="pj-wrap">
      <div ref={ref} />
      <div className="pj-foot">
        <ul className="pj-key" aria-label="Keterangan peta">
          <li><i className="k-open" aria-hidden="true" />Dibuka</li>
          <li><i className="k-rest" aria-hidden="true" />Belum dibuka</li>
          <li><i className="k-cut" aria-hidden="true" />Di zona</li>
          {data.zone.circles.length > 0 && <li><i className="k-zone" aria-hidden="true" />Zona rekomendasi</li>}
          {(sektor ?? data.zone.sector) && <li><i className="k-sec" aria-hidden="true" />Sektor, perkiraan</li>}
        </ul>
        <p className="pj-src">{data.terrain ? 'Medan: DEMNAS (BIG)' : 'Medan ilustrasi, bukan data ketinggian'} · Jalur uji, bukan jalur resmi</p>
      </div>
    </div>
  );
}
