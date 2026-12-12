import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";

async function HomeRedirect() {
  const user = await getSessionUser();
  if (user) {
    redirect("/papan/SMR");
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
