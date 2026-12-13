import { NextResponse } from "next/server";
import { z } from "zod";
import { backendFetch, BACKEND_SESSION_COOKIE, problemOf } from "@/lib/backend";
import { getClientIp, problemJson } from "@/lib/http";
import {
  checkRateLimit,
  createSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/session";
import { verifyCredentials } from "@/lib/auth/users.server";
import { API_COOKIE, backendEnabled } from "@/lib/backend/client";
import { checkRateLimit } from "@/lib/session";

const loginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`login:${ip}`, 5, 15 * 60 * 1000);
  if (!limit.allowed) {
    return problemJson(
      429,
      "Terlalu banyak percobaan masuk",
      "Tunggu beberapa menit sebelum mencoba masuk kembali.",
      undefined,
      { "Retry-After": String(limit.retryAfterSec) }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problemJson(400, "Permintaan tidak valid", "Isi JSON tidak terbaca.");
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return problemJson(
      400,
      "Input tidak valid",
      "Email atau kata sandi tidak cocok."
    );
  }

  if (backendEnabled()) return backendLogin(request, parsed.data);

  const user = verifyCredentials(parsed.data.email, parsed.data.password);
  if (!user) {
    return problemJson(401, "Gagal masuk", "Email atau kata sandi tidak cocok.");
  // Autentikasi dilakukan backend; frontend hanya meneruskan dan menyimpan sesi.
  const result = await backendFetch("/api/auth/login", {
    method: "POST",
    body: parsed.data,
    cookie: null,
  });

  if (!result.ok) {
    const p = problemOf(
      result,
      "Gagal masuk",
      "Email atau kata sandi tidak cocok."
    );
    return problemJson(p.status, p.title, p.detail, p.extra);
  }

  const user = (result.data as { user?: { email?: string } } | null)?.user;

  const response = NextResponse.json({
    ok: true,
    user: { email: user.email, role: "pengelola", orgName: user.orgName },
  });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(request),
    path: "/",
    maxAge,
  });
    user: {
      email: user?.email ?? parsed.data.email,
      role: "pengelola",
      orgName: "",
    },
  });

  const isHttps =
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https";

  if (result.setCookie) {
    const value = result.setCookie.slice(result.setCookie.indexOf("=") + 1);
    response.cookies.set(BACKEND_SESSION_COOKIE, value, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 8,
    });
  }

  return response;
}

function isHttps(request: Request): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https"
  );
}

/**
 * With BACKEND_URL set the API owns the accounts, so the credentials go there and
 * its sealed cookie is copied onto our own response. The browser then holds one
 * cookie for one origin and never talks to the API directly.
 */
async function backendLogin(
  request: Request,
  credentials: { email: string; password: string }
): Promise<NextResponse> {
  let res: Response;
  try {
    res = await fetch(`${process.env.BACKEND_URL!.replace(/\/+$/, "")}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(credentials),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    return problemJson(
      503,
      "Backend tidak menjawab",
      `Tidak dapat menghubungi layanan: ${(err as Error).message}`
    );
  }

  const text = await res.text();
  let payload: Record<string, unknown> = {};
  if (text) {
    try {
      payload = JSON.parse(text) as Record<string, unknown>;
    } catch {
      payload = {};
    }
  }

  if (!res.ok) {
    return problemJson(
      res.status,
      String(payload.title ?? "Gagal masuk"),
      String(payload.detail ?? "Email atau kata sandi tidak cocok.")
    );
  }

  // Forward the API's sealed cookie verbatim; only its name changes, because the
  // API prefix (__Host-) is tied to its own origin's HTTPS rules.
  const setCookie = res.headers.get("set-cookie") ?? "";
  const match = new RegExp(`${API_COOKIE}=([^;]+)`).exec(setCookie);
  if (!match) {
    return problemJson(
      502,
      "Sesi tidak terbentuk",
      "Backend menerima kredensial tetapi tidak mengirim cookie sesi."
    );
  }

  const user = (payload.user ?? {}) as {
    email?: string;
    role?: string;
    org_id?: number;
  };

  const response = NextResponse.json({
    ok: true,
    user: {
      email: user.email ?? credentials.email,
      role: user.role ?? "pengelola",
      orgName: "",
    },
  });

  response.cookies.set(SESSION_COOKIE_NAME, match[1], {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(request),
    path: "/",
    maxAge: 8 * 60 * 60,
  });

  return response;
}
