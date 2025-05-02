import Footer from "../components/Footer";
import Navbar from "../components/Navbar";
import ProfilePages from "./ProfilePages";

export default function page() {
    return (
        <div className="">
            <Navbar />
            <div className="pt-20">
                <ProfilePages />
            </div>
            <Footer />
        </div>
    )
}