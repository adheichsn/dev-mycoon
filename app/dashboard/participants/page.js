import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import ParticipantsView from "./components/ParticipantsView";

export default async function ParticipantsPage({ searchParams }) {
    const sp =
        searchParams && typeof searchParams.then === "function"
            ? await searchParams
            : (searchParams || {});

    const session = await getServerSession(authOptions);
    if (session?.user?.role !== "admin") {
        return <div style={{ padding: 24 }}>Unauthorized</div>;
    }

    const initial = {
        externalRole: sp.externalRole || "",
        elearnType: sp.elearnType || "",
        eventTag: sp.eventTag || "",
        elearnId: sp.elearnId || "",
        q: sp.q || "",
        hasStage: sp.hasStage || "", // masih dipakai di endpoint /participants, aman
        agg: (sp.agg === "best" || sp.agg === "latest") ? sp.agg : "latest",
        baseOnly: sp.baseOnly === "1" ? true : (sp.baseOnly === "0" ? false : true), // default true
    };

    return <ParticipantsView initialFilters={initial} />;
}
