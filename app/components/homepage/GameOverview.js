export default function GameOverview() {
    return (
        <section
            className="w-full bg-cover bg-top text-white"
            style={{
                backgroundImage: "url('/image/bg.webp')",
            }}
        >
            {/* Overlay hitam transparan */}
            <div className="bg-black/10 w-full h-full py-24 px-6 md:px-24">
                <div className="max-w-screen-xl mx-auto grid md:grid-cols-2 gap-12 items-center">
                    {/* Kiri: Judul */}
                    <div>
                        <p className="uppercase text-sm tracking-widest mb-4 text-gray-300">
                            Game Overview
                        </p>
                        <h2 className="text-3xl md:text-4xl font-bold leading-tight">
                            Confront the devastating physical<br className="hidden md:block" /> and emotional repercussions of Ellie actions.
                        </h2>
                    </div>

                    {/* Kanan: Deskripsi */}
                    <div className="text-gray-200 text-lg leading-relaxed">
                        <p className="mb-6">
                            Five years after their dangerous journey across the post-pandemic United States, Ellie and Joel have
                            settled down in Jackson, Wyoming. Living amongst a thriving community of survivors has allowed them peace
                            and stability, despite the constant threat of the infected and other, more desperate survivors.
                        </p>
                        <p>
                            When a violent event disrupts that peace, Ellie embarks on a relentless journey to carry out justice and
                            find closure. As she hunts those responsible one by one, she is confronted with the devastating physical
                            and emotional repercussions of her actions.
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
}
