'use client';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import styles from './KartuRombongan.module.css';
import type { KartuData } from './types';
import { jamWIB } from './format';
import { KartuRombongan } from './KartuRombongan';

type Props = {
  data: KartuData;
  offline: boolean;                  // navigator.onLine === false atau gagal fetch
  changed?: boolean;                 // rekomendasi/status berubah, keputusan sedang diperiksa ulang
  newer?: { text: string; onLoad: () => void } | null; // keputusan baru tersedia
  backHref?: string;
};

// Latar hijau gelap + banner + atribusi. Halaman /k/[kode] cukup merender ini.
export function KartuPage({ data, offline, changed, newer, backHref }: Props) {
  const t = jamWIB(data.dataAt);
  return (
    <main className={styles.page}>
      <div className={styles.column}>
        {offline && (
          <div className={styles.bannerOff} role="status">
            <b>MODE OFFLINE · data per {t} WIB</b>
            <span>Status bisa sudah berubah. Cek ulang saat ada sinyal.</span>
          </div>
        )}
        {!offline && changed && (
          <div className={styles.bannerChg} role="status">
            <b>Rekomendasi berubah setelah kartu dibuat.</b>
            <span>Pengelola sedang memeriksa ulang. Ikuti arahan petugas.</span>
          </div>
        )}
        {!offline && !changed && newer && (
          <div className={styles.bannerChg} role="status">
            <b>Keputusan gerbang sudah diperbarui</b>
            <span>Baru: {newer.text}. Versi lama tetap tampil sampai Anda memuatnya.</span>
            <button type="button" className={styles.btn} onClick={newer.onLoad}>Muat versi baru</button>
          </div>
        )}

        <KartuRombongan data={data} />

        {backHref && (
          <div className={styles.backRow}>
            <Link href={backHref} className={styles.backLink}>
              <ArrowLeft size={18} strokeWidth={2} aria-hidden="true" />
              <span>Kembali ke daftar kartu</span>
            </Link>
          </div>
        )}

        <p className={styles.attr}>
          Sumber: MAGMA Indonesia, PVMBG · data per {t} WIB · JagaJalur bukan kanal peringatan resmi PVMBG
        </p>
      </div>
    </main>
  );
}
