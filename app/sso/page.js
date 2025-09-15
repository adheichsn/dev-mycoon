import { Suspense } from "react";
import SSOPage from "./SSOpage";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function Page() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <SSOPage />
    </Suspense>
  );
}
