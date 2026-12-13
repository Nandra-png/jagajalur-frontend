export type Titik = { id: string; name: string; km: number; x: number; y: number };
export type PetaData = {
  /** kunci unik gerbang; ganti kunci = medan dibangun ulang */
  key: string;
  title: string;      // "G. Semeru · Ranupani"
  subtitle: string;   // "Dibuka sampai Ranu Kumbolo (km 6,59) · 13,01 km jalur"
  aria: string;       // ringkasan peta untuk pembaca layar
  totalKm: number;
  /** titik jalur [x, y] dalam unit dunia (1 unit = 50 m, x ke timur, y ke selatan) */
  trail: [number, number][];
  summit: { x: number; y: number };
  pois: Titik[];      // urut dari gerbang (km 0) ke puncak
  zone: { circles: number[]; sector: boolean; cutKm: number | null };
  open: { km: number | null; type: 'buka_penuh' | 'buka_sampai' | 'tutup' | null };
  /** opsional: DEM nyata. heights n×n (baris dari utara), unit dunia, sudah dilebihkan. Tanpa ini = relief ilustrasi. */
  terrain?: { x0: number; y0: number; size: number; n: number; heights: Float32Array };
};
export declare class PetaJalur {
  constructor(root: HTMLElement, data: PetaData);
  setData(data: PetaData): void;
  destroy(): void;
  onHint?: (hint: string) => void;
}
export declare const kmTeks: (n: number) => string;
