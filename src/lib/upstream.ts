/**
 * Satu pintu untuk alamat backend JagaJalur.
 *
 * Host TIDAK pernah ditulis di dalam path atau komponen: semua lewat variable
 * environment, jadi ganti host cukup ubah .env (atau restart tanpa ubah kode).
 *
 *   BACKEND_ORIGIN   dipakai server-side (route handler, server component)
 *                    contoh: http://127.0.0.1:4000
 *
 * Path selalu digabung dari BASE ini, tidak pernah di-hardcode:
 *   upstreamUrl("/api/gates/1/board") -> "http://127.0.0.1:4000/api/gates/1/board"
 */

export const BACKEND_ORIGIN_ENV = "BACKEND_ORIGIN";

const DEFAULT_BACKEND_ORIGIN = "http://127.0.0.1:4000";

/** Host backend aktif (tanpa trailing slash). */
export function backendOrigin(): string {
  const raw = process.env[BACKEND_ORIGIN_ENV]?.trim();
  const origin = raw && raw.length > 0 ? raw : DEFAULT_BACKEND_ORIGIN;
  return origin.replace(/\/+$/, "");
}

/** Gabung host variable + path. Path selalu diawali "/". */
export function upstreamUrl(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${backendOrigin()}${clean}`;
}

/** Header yang diteruskan ke backend (cookie sesi + IP klien asli). */
export function forwardedHeaders(
  request: Request,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {};
  const cookie = request.headers.get("cookie");
  if (cookie) headers.cookie = cookie;
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) headers["x-forwarded-for"] = forwardedFor;
  const realIp = request.headers.get("x-real-ip");
  if (realIp) headers["x-real-ip"] = realIp;
  return { ...headers, ...(extra ?? {}) };
}
