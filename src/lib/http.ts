import { NextResponse } from "next/server";

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  [key: string]: unknown;
}

export function problemJson(
  status: number,
  title: string,
  detail: string,
  extra?: Record<string, unknown>,
  headers?: HeadersInit
): NextResponse<ProblemDetails> {
  const body: ProblemDetails = {
    type: `https://jagajalur.local/errors/${status}`,
    title,
    status,
    detail,
    ...extra,
  };

  return NextResponse.json(body, {
    status,
    headers: {
      "Content-Type": "application/problem+json",
      "Cache-Control": "no-store",
      ...(headers ?? {}),
    },
  });
}

/**
 * Client address used as a rate-limit key.
 *
 * Forwarded headers are attacker-controlled unless a proxy in front of the app
 * sets them, so they are only read when TRUSTED_PROXY=1 is declared. Without
 * that, every caller shares one bucket rather than being spoofable per request.
 */
export function getClientIp(request: Request): string {
  if (process.env.TRUSTED_PROXY === "1") {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
      return forwarded.split(",")[0]?.trim() || "127.0.0.1";
    }
    return request.headers.get("x-real-ip") ?? "127.0.0.1";
  }
  return "127.0.0.1";
}
