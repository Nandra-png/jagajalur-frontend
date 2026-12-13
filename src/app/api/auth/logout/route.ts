import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { backendFetch, BACKEND_SESSION_COOKIE } from "@/lib/backend";

export async function POST(request: Request) {
  const isProduction = process.env.NODE_ENV === "production";
  // Hapus sesi di backend juga (bukan cuma cookie browser).
  const store = await cookies();
  const session = store.get(BACKEND_SESSION_COOKIE)?.value ?? null;
  await backendFetch("/api/auth/logout", { method: "POST", cookie: session });

  const isHttps =
    isProduction ||
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https";

  const response = NextResponse.json({ ok: true });
  response.cookies.set(BACKEND_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
  return response;
}
