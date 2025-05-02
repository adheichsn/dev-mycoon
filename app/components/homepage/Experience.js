import Image from 'next/image';

export default function Experience() {
    const features = [
        {
            title: "A complex and emotional story",
            text: "Experience the escalating moral conflicts created by Ellie’s relentless pursuit of vengeance. The cycle of violence left in her wake will challenge your notions of right versus wrong, good versus evil, and hero versus villain.",
            img: "/image/ellie-dina.webp",
        },
        {
            title: "Tense action-survival gameplay",
            text: "New and evolved gameplay systems deliver upon the life-or-death stakes of Ellie’s journey through the hostile world. Feel her desperate struggle for survival through improved features such as high-intensity melee combat, fluid movement, and dynamic stealth...",
            img: "/image/ellie3.webp",
        },
        {
            title: "A beautiful yet dangerous world",
            text: "Set out on Ellie’s journey, taking her from the peaceful mountains and forests of Jackson to the lush, overgrown ruins of greater Seattle. Encounter new survivor groups, unfamiliar and treacherous environments, and terrifying evolutions of the infected.",
            img: "/image/ellie5.webp",
        },
    ];

    return (
        <div className="bg-black text-white py-20 px-4 md:px-24">
            <h2 className="text-4xl md:text-5xl font-bold text-center mb-16">
                A ground-breaking experience
            </h2>
            <div className="grid md:grid-cols-3 gap-16">
                {features.map((feature, index) => (
                    <div key={index} className="text-center">
                        <div className="relative w-full h-80 mb-6">
                            <Image
                                src={feature.img}
                                alt={feature.title}
                                fill
                                className="object-cover rounded-lg"
                            />
                        </div>
                        <h3 className="text-2xl font-semibold mb-3">{feature.title}</h3>
                        <p className="text-base text-gray-300">{feature.text}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}
