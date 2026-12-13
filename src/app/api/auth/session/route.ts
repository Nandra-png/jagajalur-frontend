import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { backendFetch, BACKEND_SESSION_COOKIE } from "@/lib/backend";

/**
 * Status sesi. Sesi dianggap sah bila backend menjawab board dengan 200
 * (sesi backend tersimpan di cookie jj_backend_session dan hanya backend
 * yang bisa memverifikasinya).
 */
export async function GET() {
  const store = await cookies();
  const session = store.get(BACKEND_SESSION_COOKIE)?.value ?? null;

  if (!session) {
    return NextResponse.json(
      { authenticated: false, user: null, gateCount: 0, pendingCount: 0, activeAlert: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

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
