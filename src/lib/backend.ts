import { cookies } from "next/headers";
import { backendOrigin, upstreamUrl } from "@/lib/upstream";

/**
 * Klien backend JagaJalur (Fastify + PostGIS).
 *
 * ATURAN HOST: alamat backend SELALU lewat BACKEND_ORIGIN (src/lib/upstream.ts).
 * Tidak ada URL backend yang di-hardcode di file ini maupun di route mana pun.
 *
 * ATURAN COOKIE: sesi backend disimpan di cookie `jj_backend_session`
 * (HttpOnly, first-party). Cookie `jj_session` milik frontend TIDAK dipakai
 * sebagai sesi backend, supaya tidak saling menimpa (keduanya bernama sama di
 * backend). Semua request ke backend mengirim cookie sesi backend yang benar.
 */

export const BACKEND_SESSION_COOKIE = "jj_backend_session";

/** Nama cookie sesi milik backend (dipakai saat meneruskan cookie). */
export const UPSTREAM_COOKIE_NAME = "jj_session";

export interface BackendResult {
  ok: boolean;
  status: number;
  /** Body JSON backend (problem+json juga JSON). */
  data: unknown;
  /** Set-Cookie mentah dari backend, bila ada. */
  setCookie: string | null;
  /** Pesan bila backend tidak terjangkau. */
  unreachable: boolean;
}

export async function backendFetch(
  path: string,
  init: { method?: string; body?: unknown; cookie?: string | null } = {}
): Promise<BackendResult> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = { accept: "application/json" };

  let cookie = init.cookie;
  if (cookie === undefined) {
    const store = await cookies();
    cookie = store.get(BACKEND_SESSION_COOKIE)?.value ?? null;
  }
  if (cookie) headers.cookie = `${UPSTREAM_COOKIE_NAME}=${cookie}`;

  let body: string | undefined;
  if (init.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.body);
  }

  let response: Response;
  try {
    response = await fetch(upstreamUrl(path), {
      method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return {
      ok: false,
      status: 502,
      data: {
        type: "about:blank",
        title: "Backend tidak terjangkau",
        status: 502,
        detail: `Gagal menghubungi backend di ${backendOrigin()}. Periksa BACKEND_ORIGIN dan pastikan API berjalan.`,
      },
      setCookie: null,
      unreachable: true,
    };
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { type: "about:blank", title: "Balasan backend tidak terbaca", status: response.status, detail: text.slice(0, 300) };
    }
  }

  // Backend mengirim sesi lewat set-cookie; ambil HANYA pasangan nama=nilai.
  const rawSetCookie =
    response.headers.getSetCookie?.() ??
    (response.headers.get("set-cookie") ? [response.headers.get("set-cookie") as string] : []);
  const first = rawSetCookie[0] ?? null;
  const sessionCookie = first ? first.split(";")[0].trim() : null;

  return { ok: response.ok, status: response.status, data, setCookie: sessionCookie, unreachable: false };
}

/** Ambil pesan masalah dari body problem+json backend. */
export function problemOf(
  result: BackendResult,
  fallbackTitle: string,
  fallbackDetail: string
): { status: number; title: string; detail: string; extra?: Record<string, unknown> } {
  const body = result.data as Record<string, unknown> | null;
  const title = typeof body?.title === "string" && body.title !== "about:blank" ? body.title : fallbackTitle;
  const detail = typeof body?.detail === "string" ? body.detail : fallbackDetail;
  const extra: Record<string, unknown> = {};
  if (body && Array.isArray(body.issues)) extra.issues = body.issues;
  if (body && typeof body.active_zone_id === "number") extra.active_zone_id = body.active_zone_id;
  return { status: result.status, title, detail, ...(Object.keys(extra).length ? { extra } : {}) };
}
