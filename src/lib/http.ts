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

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "127.0.0.1";
  }
  return request.headers.get("x-real-ip") ?? "127.0.0.1";
}
