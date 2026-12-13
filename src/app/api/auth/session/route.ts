import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getSessionInfo } from "@/lib/backend/source";
import { getActiveUnackedAlert, listGateSummaries } from "@/lib/store";

export async function GET() {
  const user = await getSessionUser();

  if (backendEnabled()) {
    const info = await getSessionInfo();
    return NextResponse.json(
      {
        authenticated: info.authenticated,
        user: info.user,
        gateCount: info.gateCount,
        pendingCount: info.pendingCount,
        activeAlert: null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const gates = listGateSummaries();
  const pendingCount = gates.filter((g) => g.perlu_diperiksa).length;
  const activeAlert = getActiveUnackedAlert();

  return NextResponse.json(
    {
      authenticated: Boolean(user),
      user: user
        ? { email: user.email, role: user.role, orgName: user.orgName }
        : null,
      gateCount: gates.length,
      pendingCount,
      activeAlert: user ? activeAlert : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
