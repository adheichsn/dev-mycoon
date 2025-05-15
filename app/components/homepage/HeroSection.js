import Image from 'next/image';
import Link from 'next/link';
import FAQSection from './FaqSection';

const images = [
    { src: '/image/zendohome1.png', alt: 'ZENDO Scene 1' },
    { src: '/image/zendohome2.png', alt: 'ZENDO Scene 2' },
    { src: '/image/zendohome3.png', alt: 'ZENDO Scene 3' },
    { src: '/image/zendohome4.png', alt: 'ZENDO Scene 4' },
];

const features = [
    {
        img: "/fitur/fitur1.png",
        title: 'Skenario Bisnis Nyata',
        description: 'Menghadirkan tantangan seperti dunia kerja sebenarnya.',
    },
    {
        img: "/fitur/fitur2.png",
        title: 'Profiling Pelanggan',
        description: 'Membantu memahami tipe pelanggan dengan lebih baik.',
    },
    {
        img: "/fitur/fitur3.png",
        title: 'Strategi Dinamis',
        description: 'Kembangkan pendekatan yang fleksibel dan adaptif.',
    },
    {
        img: "/fitur/fitur4.png",
        title: 'Gamifikasi Interaktif',
        description: 'Belajar sambil bermain dengan elemen yang seru.',
    },
    {
        img: "/fitur/fitur5.png",
        title: 'Pengambilan Keputusan',
        description: 'Latih insting strategis dalam berbagai situasi.',
    },
];

export default function HeroSection() {
    return (
        <>
            {/* HERO */}
            <div className="pt-20">
                <article className="max-w-7xl mx-auto flex flex-col-reverse md:flex-row gap-8 items-center justify-between px-4 md:px-8 lg:px-12 bg-[#F2F2F2] mb-10 lg:mb-20 py-8 rounded-3xl">
                    <div className="md:w-[55%] flex flex-col gap-6 md:gap-8">
                        <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-[#1E1E1E]">
                            Level Up Your Consultative Selling Game!
                        </h1>
                        <p className="text-base md:text-lg lg:text-xl text-[#585981] font-bold">
                            Game-based learning interaktif untuk membantumu menguasai consultative selling secara praktis, seru, dan aplikatif – dirancang khusus untuk AM & HOTD Telkom.
                        </p>
                        <div>
                            <Link
                                href="/simulation"
                                className="inline-block text-white font-semibold bg-red-600 px-10 py-4 rounded-lg hover:bg-red-700 transition-all duration-150"
                            >
                                <p className="text-sm md:text-base">Mulai Sekarang</p>
                            </Link>
                        </div>
                    </div>

                    <div className="w-full md:w-[45%] flex justify-center items-center">
                        <Image
                            src="/image/mycoon.png"
                            alt="Illustration"
                            width={500}
                            height={500}
                            className="rounded-lg w-full max-w-xs md:max-w-md lg:max-w-lg object-contain"
                        />
                    </div>
                </article>
            </div>

            {/* Mengapa Perlu KYUBI */}
            <section className="pb-20 pt-10 px-4 md:px-8 lg:px-12">
                <div className="max-w-7xl mx-auto">
                    <h2 className="text-4xl md:text-5xl font-extrabold text-center mb-5">
                        Mengapa Perlu MyCoon?
                    </h2>
                    <p className="text-lg text-center text-gray-600 font-bold">
                        MyCoon adalah solusi simulasi interaktif untuk berlatih strategi secara aman, realistis, dan aplikatif.
                    </p>

                    <div className="mt-10">
                        <div className="relative w-full aspect-[3/2]">
                            <Image
                                src="/image/zendohome.png"
                                alt="ZENDO"
                                fill
                                className="rounded-lg object-contain"
                            />
                        </div>
                    </div>
                </div>
            </section>

            {/* Apa Itu KYUBI */}
            <section className="pb-20 px-4 md:px-8 lg:px-12">
                <div className="max-w-7xl mx-auto">
                    <h2 className="text-4xl md:text-5xl font-extrabold text-center mb-5">
                        Apa Itu MyCoon?
                    </h2>
                    <p className="text-lg text-center text-gray-600 mb-12 font-bold">
                        MyCoon adalah game simulasi pembelajaran untuk AM & HOTD Telkom, yang mengajarkan consultative selling melalui
                        skenario bisnis nyata, profiling pelanggan, dan strategi praktis yang relevan dengan pekerjaan.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-8">
                        {images.map((img, idx) => (
                            <div key={idx} className="rounded-lg overflow-hidden shadow-md">
                                <Image
                                    src={img.src}
                                    alt={img.alt}
                                    width={1000}
                                    height={600}
                                    className="w-full h-auto object-cover"
                                />
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Fitur KYUBI */}
            <section className="bg-gray-100 py-16 px-4 md:px-8 lg:px-12">
                <div className="max-w-7xl mx-auto">
                    <h2 className="text-4xl md:text-5xl font-extrabold text-center mb-5">
                        5 Fitur Kunci MyCoon
                    </h2>
                    <p className="text-lg text-center text-gray-600 mb-12 font-bold">
                        Lima fitur yang dirancang untuk bantu kamu belajar consultative selling dengan cara yang fun dan efektif.
                    </p>

                    {/* Baris 1: 3 fitur */}
                    <div className="flex flex-wrap justify-center gap-6 mb-6">
                        {features.slice(0, 3).map((feature, index) => (
                            <div key={index} className="bg-[#DA4A4A] text-white rounded-2xl p-6 text-center shadow-md w-[280px]">
                                <div className="mb-4 flex justify-center">
                                    <Image src={feature.img} alt={feature.title} width={100} height={100} className="object-contain" />
                                </div>
                                <h3 className="text-lg font-semibold mb-2">{feature.title}</h3>
                                <p className="text-sm">{feature.description}</p>
                            </div>
                        ))}
                    </div>

                    {/* Baris 2: 2 fitur */}
                    <div className="flex flex-wrap justify-center gap-6">
                        {features.slice(3).map((feature, index) => (
                            <div key={index + 3} className="bg-[#DA4A4A] text-white rounded-2xl p-6 text-center shadow-md w-[280px]">
                                <div className="mb-4 flex justify-center">
                                    <Image src={feature.img} alt={feature.title} width={100} height={100} className="object-contain" />
                                </div>
                                <h3 className="text-lg font-semibold mb-2">{feature.title}</h3>
                                <p className="text-sm">{feature.description}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Video Section */}
            <section className="pb-20 pt-15 px-4 md:px-8 lg:px-12">
                <div className="max-w-7xl mx-auto">
                    <h2 className="text-4xl md:text-5xl font-extrabold text-center mb-5">
                        Intip Keseruan di MyCoon
                    </h2>
                    <p className="text-lg text-center text-gray-600 font-bold">
                        MyCoon adalah solusi simulasi interaktif untuk berlatih strategi secara aman, realistis, dan aplikatif.
                    </p>

                    <div className="mt-5">
                        <div className="relative w-full aspect-[16/9]">
                            <video
                                src="/video/GBL.mp4"
                                autoPlay
                                loop
                                muted
                                playsInline
                                controls
                                className="rounded-xl object-containe w-full h-full"
                            />
                            {/* <iframe
                                src="https://www.youtube.com/embed/VQRLujxTm3c"
                                className="w-full h-full rounded-xl"
                                title="YouTube video"
                                frameBorder="0"
                                allow="autoplay; encrypted-media"
                                allowFullScreen
                            ></iframe> */}
                        </div>
                    </div>
                </div>
            </section>

            {/* Zendo */}
            <section className="bg-gray-100 py-16 px-4 md:px-8 lg:px-12">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-10">
                    {/* Gambar Coach Zen */}
                    <div className="flex justify-center md:w-1/2">
                        <Image
                            src="/image/mycoons.png"
                            alt="Illustration"
                            width={350}
                            height={350}
                            className="object-contain"
                        />
                    </div>

                    {/* Teks dan CTA */}
                    <div className="text-center md:text-left md:w-1/2">
                        <h2 className="text-4xl md:text-4xl font-extrabold mb-5">
                            Belajar Lebih Mudah <br className="hidden md:block" />
                            Bareng MyCoon
                        </h2>
                        <p className="text-gray-600 text-lg mb-6 font-bold">
                            AI Coach yang memberikan feedback cepat untuk memudahkan penguasaan skill consultative selling.
                        </p>
                        <Link href="/simulation" className="bg-red-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-red-700 transition">
                            Mulai Sekarang
                        </Link>
                    </div>
                </div>
            </section>

            <section>
                <FAQSection />
            </section>
        </>
    );
}
