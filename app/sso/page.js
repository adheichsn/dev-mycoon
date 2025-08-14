export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

import SsoPage from "./SsoPages";
import { Suspense } from "react";

export default function Page() {
    return (
        <Suspense fallback={<p>Loading...</p>}>
            <SsoPage />
        </Suspense>
    );
}