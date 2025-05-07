import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";

export default async function SimulationPages() {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "user") {
        redirect("/pages/login");
    }

    return (
        <div className="text-center py-20 text-2xl">
            Welcome, {session.user.name}! <br />
            This is the Simulation Page.
        </div>
    );
}

