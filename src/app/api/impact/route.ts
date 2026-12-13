import { NextResponse } from "next/server";
import { backendFetch } from "@/lib/backend";
import { toImpact } from "@/lib/backend-adapter";

export async function GET() {
  const result = await backendFetch("/api/impact");
  if (!result.ok) {
    return NextResponse.json(
      toImpact({ gates: [] }),
      { status: result.status, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(
    toImpact(result.data as Parameters<typeof toImpact>[0]),
    { headers: { "Cache-Control": "no-store" } }
  );
}
