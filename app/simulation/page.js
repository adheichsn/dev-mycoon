import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SimulationClient from "./SimulationClient";

export const metadata = { title: "Simulation - Simulation Based Learning", description: "Simulation" };

export default async function Page() {
    const session = await getServerSession(authOptions);
    if (!session || session.user?.role !== "user") redirect("/pages/login");

    const accessToken =
        session.user?.accessToken || session.user?.extToken || session.user?.token || null;

    return (
        <div>
            <Navbar />
            <div className="min-h-screen">
                <SimulationClient accessToken={accessToken} />
            </div>
            <Footer />
        </div>
    );
}
