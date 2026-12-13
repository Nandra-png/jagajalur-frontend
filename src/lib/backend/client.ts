import "server-only";

import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME } from "@/lib/cookie-name";

/**
 * Thin client for the JagaJalur API (Fastify, 127.0.0.1:4000).
 *
 * The API is never called from the browser: the session cookie is HttpOnly and
 * this server forwards it, so the browser keeps talking to one origin and CORS
 * stays off. Set BACKEND_URL to enable it; with no value the app falls back to
 * the in-memory demo store so the screens still render without a database.
 */

export const BACKEND_URL = (process.env.BACKEND_URL ?? "").replace(/\/+$/, "");

/** True when the screens should read from the API instead of the demo store. */
export function backendEnabled(): boolean {
  return BACKEND_URL.length > 0;
}

/** The API's own cookie name, used when forwarding the sealed value to it. */
export const API_COOKIE = "jj_session";

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  /** Raw problem+json body, so the caller can forward fieldErrors untouched. */
  problem: Record<string, unknown> | null;
}

function problemFrom(status: number, body: unknown): Record<string, unknown> {
  if (body && typeof body === "object") return body as Record<string, unknown>;
  return {
    type: "about:blank",
    title: status === 404 ? "Tidak ditemukan" : "Permintaan gagal",
    status,
    detail: "Server tidak mengirim keterangan.",
  };
}

async function request<T>(
  path: string,
  init: RequestInit & { cookie?: string } = {}
): Promise<ApiResult<T>> {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", `${API_COOKIE}=${init.cookie}`);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(`${BACKEND_URL}${path}`, {
      ...init,
      headers,
      // Every call is per-user and time sensitive; nothing may be cached.
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    // A dead backend is a 503 the screens can show, not an unhandled rejection.
    return {
      ok: false,
      status: 503,
      data: null,
      problem: {
        type: "about:blank",
        title: "Backend tidak menjawab",
        status: 503,
        detail: `Tidak dapat menghubungi ${BACKEND_URL}: ${(err as Error).message}`,
      },
    };
  }

  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      data: null,
      problem: problemFrom(res.status, body),
    };
  }

  return { ok: true, status: res.status, data: body as T, problem: null };
}

/** Reads the sealed session cookie the API set. */
export async function sessionCookie(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value;
}

export const backend = {
  async get<T>(path: string): Promise<ApiResult<T>> {
    return request<T>(path, { method: "GET", cookie: await sessionCookie() });
  },

  async post<T>(path: string, body?: unknown): Promise<ApiResult<T>> {
    return request<T>(path, {
      method: "POST",
      cookie: await sessionCookie(),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  },

  /** POST without a body, for endpoints such as logout and ack. */
  async postEmpty<T>(path: string): Promise<ApiResult<T>> {
    return request<T>(path, { method: "POST", cookie: await sessionCookie() });
  },

  /** POST raw text payload (e.g. application/gpx+xml for trail uploads). */
  async postRaw<T>(
    path: string,
    body: string,
    contentType: string,
    extraHeaders?: Record<string, string>
  ): Promise<ApiResult<T>> {
    return request<T>(path, {
      method: "POST",
      cookie: await sessionCookie(),
      headers: { "content-type": contentType, ...extraHeaders },
      body,
    });
  },

  /** Login is the one call that must not send the old cookie. */
  async login<T>(email: string, password: string): Promise<ApiResult<T>> {
    return request<T>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },
};
