"use client";

import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import { useEffect } from 'react';
import 'swiper/css';

const slides = [
    {
        type: 'video',
        src: 'https://www.youtube.com/embed/vhII1qlcZ4E',
    },
    {
        type: 'video',
        src: 'https://www.youtube.com/embed/psit-4r_hys?si=mpuK7SihQb5fV0a-',
    },
    {
        type: 'video',
        src: 'https://www.youtube.com/embed/eOiUtRF8k28?si=ADG50qGOfGbOZWj2',
    },
    { type: 'image', src: '/image/ellie.webp' },
    { type: 'image', src: '/image/ellie2.webp' },
    { type: 'image', src: '/image/ellie3.webp' },
    { type: 'image', src: '/image/dina.webp' },
    { type: 'image', src: '/image/ellie4.webp' },
    { type: 'image', src: '/image/joel.webp' },
    { type: 'image', src: '/image/seattle2.webp' },
    { type: 'image', src: '/image/seattle.webp' },
];

export default function ImageCarousel() {
    // Optional: styling nav buttons if needed after DOM rendered
    useEffect(() => {
        const buttons = document.querySelectorAll('.swiper-button-prev, .swiper-button-next');
        buttons.forEach(btn => {
            btn.classList.add(
                'rounded-full',
                'flex',
                'items-center',
                'justify-center',
                'text-black',
                'shadow-md'
            );
        });
    }, []);

    return (
        <Swiper
            modules={[Navigation, Pagination]}
            spaceBetween={20}
            slidesPerView={1.2}
            loop={true}
            navigation
            pagination={{ clickable: true }}
            grabCursor={true}
            breakpoints={{
                768: { slidesPerView: 2.5 },
                1024: { slidesPerView: 3.5 },
            }}
            className="rounded-xl"
        >
            {slides.map((slide, i) => (
                <SwiperSlide key={i}>
                    {slide.type === 'image' ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={slide.src}
                            alt={`Slide ${i}`}
                            className="rounded-xl object-cover w-full h-64"
                        />
                    ) : (
                        <div className="relative w-full h-64">
                            <iframe
                                className="w-full h-full rounded-xl"
                                src={slide.src}
                                title="YouTube video"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                            />
                        </div>
                    )}
                </SwiperSlide>
            ))}
        </Swiper>
    );
}
