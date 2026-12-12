import { NextResponse } from "next/server";
import { getImpactSummary } from "@/lib/store";

export async function GET() {
  return NextResponse.json(getImpactSummary(), {
    headers: { "Cache-Control": "no-store" },
  });
}
