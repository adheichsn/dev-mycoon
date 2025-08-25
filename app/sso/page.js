export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

import { Suspense } from "react";
import SsoPage from "./SsoPages";

export default function Page() {
    return (
        <Suspense fallback={<p>Loading...</p>}>
            <SsoPage />
        </Suspense>
    );
}
