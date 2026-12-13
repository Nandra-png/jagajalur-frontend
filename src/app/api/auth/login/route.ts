import { NextResponse } from "next/server";
import { z } from "zod";
import { backendFetch, BACKEND_SESSION_COOKIE, problemOf } from "@/lib/backend";
import { getClientIp, problemJson } from "@/lib/http";
import { checkRateLimit } from "@/lib/session";

const loginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  // Bila DEMO_RATE_LIMIT_OFF=1, batas laju login dimatikan (hanya untuk demo/uji).
  const rateLimitOn = process.env.DEMO_RATE_LIMIT_OFF !== "1";
  const limit = rateLimitOn
    ? checkRateLimit(`login:${ip}`, 5, 15 * 60 * 1000)
    : { allowed: true, retryAfterSec: 0 };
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
