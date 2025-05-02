import ImageCarousel from "../ui/ImageCarousel";
import Experience from "./Experience";
import GameOverview from "./GameOverview";

export default function Home() {
    return (
        <><div className="pt-20 relative bg-black text-white min-h-screen overflow-x-hidden">
            {/* Video Background */}
            <video
                autoPlay
                loop
                muted
                playsInline
                className="absolute inset-0 w-full h-full object-cover z-0"
            >
                <source src="/video/tlou2.mp4" type="video/mp4" />
                Your browser does not support the video tag.
            </video>

            {/* Overlay */}
            <div className="absolute inset-0 bg-black/70 z-0" />

            {/* Content */}
            <div className="relative z-10 max-w-5xl mx-auto px-6 py-24">
                <h1 className="text-4xl md:text-5xl font-bold leading-tight mb-4">
                    Simulation Based Learning<br />
                    Standard Edition (Simplified Chinese, English, Korean, Thai, Traditional Chinese)
                </h1>
                <p className="text-sm mb-2 font-semibold">smarteye.id x Marshall</p>
                <div className="inline-block bg-white text-black px-2 py-1 text-xs font-medium rounded mb-6">
                    VR Required
                </div>
            </div>

            {/* Carousel Section */}
            <div className="relative z-10 mt-12 pb-24 px-4">
                <ImageCarousel />
            </div>
        </div>
        <GameOverview />
        <Experience />
        </>
    );
}
