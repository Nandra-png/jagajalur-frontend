import { NextRequest, NextResponse } from "next/server";
import { problemJson } from "@/lib/http";
import { forwardedHeaders, upstreamUrl } from "@/lib/upstream";

/**
 * Proxy tipis ke backend JagaJalur (Fastify). Cookie sesi backend (jj_session)
 * diteruskan bolak-balik supaya tetap first-party di browser.
 *
 * Host backend SELALU dari variable BACKEND_ORIGIN (src/lib/upstream.ts).
 * Path dibangun dari variabel: "/api/proxy/gates/1/board" -> BACKEND_ORIGIN + "/api/gates/1/board".
 */

type Ctx = { params: Promise<{ path: string[] }> };

async function forward(request: NextRequest, ctx: Ctx, method: string) {
  const { path } = await ctx.params;
  const target = upstreamUrl(`/api/${path.join("/")}`);
  const search = new URL(request.url).search;

  const init: RequestInit = {
    method,
    headers: forwardedHeaders(request),
    cache: "no-store",
    redirect: "manual",
  };

  if (method !== "GET" && method !== "HEAD") {
    const raw = await request.text();
    if (raw) {
      init.body = raw;
      (init.headers as Record<string, string>)["content-type"] =
        request.headers.get("content-type") ?? "application/json";
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(target + search, init);
  } catch {
    return problemJson(
      502,
      "Backend tidak terjangkau",
      `Gagal menghubungi backend di ${upstreamUrl("/")}. Periksa BACKEND_ORIGIN dan pastikan API berjalan.`
    );
  }

  const body = await upstream.text();
  const response = new NextResponse(body, {
    status: upstream.status,
    headers: {
      "Content-Type":
        upstream.headers.get("content-type") ?? "application/json",
      "Cache-Control": "no-store",
    },
  });
  const setCookie = upstream.headers.get("set-cookie");
  if (setCookie) response.headers.set("set-cookie", setCookie);
  return response;
}

export async function GET(request: NextRequest, ctx: Ctx) {
  return forward(request, ctx, "GET");
}
export async function POST(request: NextRequest, ctx: Ctx) {
  return forward(request, ctx, "POST");
}
