import { Suspense } from "react";
import SSOPage from "./SSOpage";
import CircularProgress from '@mui/material/CircularProgress';

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function Page() {
  return (
    <Suspense fallback={<CircularProgress />}>
      <SSOPage />
    </Suspense>
  );
}
