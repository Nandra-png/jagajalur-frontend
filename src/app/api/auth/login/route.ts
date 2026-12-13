import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp, problemJson } from "@/lib/http";
import {
  checkRateLimit,
  createSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/session";
import { verifyCredentials } from "@/lib/auth/users.server";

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

  const user = verifyCredentials(parsed.data.email, parsed.data.password);
  if (!user) {
    return problemJson(
      401,
      "Gagal masuk",
      "Email atau kata sandi tidak cocok."
    );
  }

  const { token, maxAge } = createSessionToken({
    email: user.email,
    role: "pengelola",
    orgName: user.orgName,
  });

  const response = NextResponse.json({
    ok: true,
    user: {
      email: user.email,
      role: "pengelola",
      orgName: user.orgName,
    },
  });

  const isProduction = process.env.NODE_ENV === "production";
  const isHttps =
    isProduction ||
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https";

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge,
  });

  return response;
}
