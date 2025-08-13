import SsoPage from "./SsoPages";
import { Suspense } from "react";

export default function Page() {
    return (
        <Suspense fallback={<p>Loading...</p>}>
            <SsoPage />
        </Suspense>
    );
}
