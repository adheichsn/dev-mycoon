import Footer from "./components/Footer";
import HomePages from "./components/homepage/HomePages";
import Navbar from "./components/Navbar";

export default function Home() {
  return (
    <div>
      <Navbar />
      <HomePages />
      <Footer />
    </div>
  );
}
