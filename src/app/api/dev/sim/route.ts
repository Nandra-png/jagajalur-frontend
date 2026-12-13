import { problemJson } from "@/lib/http";

/**
 * Endpoint simulasi hanya milik store in-memory lama. Dengan backend,
 * simulasi dilakukan lewat seed/fixture backend, bukan endpoint ini.
 */
export async function POST() {
  return problemJson(
    404,
    "Tidak tersedia",
    "Simulasi tidak aktif saat aplikasi memakai backend."
  );
}
