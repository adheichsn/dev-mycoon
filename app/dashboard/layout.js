import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import DashboardClient from "./components/DashboardClient";
import Footer from "../components/Footer";

export default async function Dashboard() {
    const session = await getServerSession(authOptions);

    if (!session) redirect("/pages/login");
    if (session.user.role !== "admin") redirect("/simulation");

    return (
        <div className="p-6">
            <h1 className="text-2xl font-bold mb-4">
                DashboardPages - Welcome Admin {session.user.name}
            </h1>
            <DashboardClient />

            <Footer />
        </div>
    );
}
