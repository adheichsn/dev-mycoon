import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";

export default async function SimulationPages() {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "user") {
        redirect("/pages/login");
    }

    return (
        <div className="w-screen h-screen overflow-x-hidden overflow-y-hidden m-0 p-0 relative">
            <iframe
                src="/Game-based Learning Corpu (For-Server-Smarteye) (06022025 2302)/index.html"
                className="absolute top-0 left-0 w-full h-full border-none"
                allow="fullscreen"
                title="Unity WebGL Fullscreen"
            />
        </div>
    );
}

