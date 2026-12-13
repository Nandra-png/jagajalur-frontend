import { Suspense } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { BACKEND_SESSION_COOKIE } from "@/lib/backend";

async function HomeRedirect() {
  const store = await cookies();
  if (store.get(BACKEND_SESSION_COOKIE)) {
    redirect("/papan/1");
  }
  redirect("/masuk");
  return null;
}

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomeRedirect />
    </Suspense>
  );
}
