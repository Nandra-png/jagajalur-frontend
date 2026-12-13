import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { backendEnabled, getSessionInfo } from "@/lib/backend/source";
import { getActiveUnackedAlert, listGateSummaries } from "@/lib/store";
import { cookies } from "next/headers";
import { backendFetch, BACKEND_SESSION_COOKIE } from "@/lib/backend";

/**
 * Status sesi. Sesi dianggap sah bila backend menjawab board dengan 200
 * (sesi backend tersimpan di cookie jj_backend_session dan hanya backend
 * yang bisa memverifikasinya).
 */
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
  const store = await cookies();
  const session = store.get(BACKEND_SESSION_COOKIE)?.value ?? null;

  if (!session) {
    return NextResponse.json(
      { authenticated: false, user: null, gateCount: 0, pendingCount: 0, activeAlert: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const gates = listGateSummaries();
  const pendingCount = gates.filter((g) => g.perlu_diperiksa).length;
  const activeAlert = getActiveUnackedAlert();
  const probe = await backendFetch("/api/gates/1/board", { cookie: session });

  if (probe.status === 401 || probe.status === 403) {
    return NextResponse.json(
      { authenticated: false, user: null, gateCount: 0, pendingCount: 0, activeAlert: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      user: { email: "", role: "pengelola", orgName: "" },
      gateCount: 0,
      pendingCount: 0,
      activeAlert: null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
