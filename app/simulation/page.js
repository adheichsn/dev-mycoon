import Footer from "../components/Footer";
import Navbar from "../components/Navbar";
import SimulationPages from "./SimulationPage";

export const metadata = {
    title: "Game - rated by create next app",
};

export default function page() {
    return (
        <div>
            <Navbar />
            <div className="min-h-screen">
                <SimulationPages />
            </div>
            <Footer />
        </div>
    )
}