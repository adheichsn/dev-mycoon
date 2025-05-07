"use client";

import {
    Accordion,
    AccordionSummary,
    AccordionDetails,
    Typography,
    Container,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

const faqs = [
    {
        question: "Apa itu Game-Based Learning dengan model Visual Novel?",
        answer:
            "Game Based Learning adalah metode belajar interaktif berbasis cerita, di mana kamu berperan sebagai karakter dalam situasi nyata misalnya saat menemui klien, menggali kebutuhan mereka, dan menyusun solusi. Cerita akan berkembang sesuai keputusan yang kamu buat, sehingga belajar terasa seperti bermain game sambil tetap fokus pada keterampilan nyata.",
    },
    {
        question: "Apa tujuan dari game ini?",
        answer:
            "Untuk melatih kemampuan consultative selling melalui simulasi interaktif yang merefleksikan situasi nyata yang dihadapi Account Manager di lapangan.",
    },
    {
        question: "Materi apa yang dipelajari di dalam game ini?",
        answer:
            "Kamu akan belajar Consultative Selling—mulai dari memahami klien, membangun hubungan, menggali kebutuhan, hingga memberikan solusi relevan. Semuanya disampaikan melalui situasi dan dialog yang realistis seperti di dunia kerja sebenarnya.",
    },
    {
        question: "Apakah game ini hanya untuk pemula?",
        answer:
            "New Talent (peserta onboarding), Account Manager aktif yang ingin upgrade skill, dan Head of Delivery (HOTD) yang ingin meninjau pola pikir timnya.",
    },
    {
        question: "Apakah saya perlu keahlian teknis untuk memainkannya?",
        answer:
            "Tidak sama sekali. Game ini dirancang untuk semua level pengguna. Cukup klik dan pilih opsi yang kamu anggap paling tepat. Tidak ada coding, tidak ada instalasi rumit.",
    },
    {
        question: "Berapa lama waktu yang dibutuhkan untuk menyelesaikan satu sesi?",
        answer:
            "Setiap sesi berlangsung sekitar 15–20 menit, tergantung pilihanmu. Karena game ini modular, kamu bisa main kapan saja dan lanjutkan dari tempat terakhir.",
    },
    {
        question: "Apa hubungannya dengan solusi Telkom?",
        answer:
            "Semua skenario, solusi, dan percakapan dirancang untuk merefleksikan produk dan pendekatan Telkom. Jadi, saat kamu belajar dan memilih solusi, kamu juga sedang memahami bagaimana menerapkan layanan Telkom untuk kebutuhan nyata klien.",
    },
    {
        question: "Bagaimana hasil permainan diukur?",
        answer:
            "Hasil diukur lewat penilaian keputusan pemain, mencakup ketepatan identifikasi masalah, relevansi solusi, pendekatan kolaboratif, dan cara menangani keberatan klien.",
    },
    {
        question: "Apakah saya bisa mencoba ulang atau mengulang keputusan?",
        answer:
            "Ya, kamu bisa mengulang sesi untuk melihat hasil dari pilihan berbeda. Ini memberi kesempatan untuk belajar dari kesalahan dan mencoba pendekatan baru.",
    },
    {
        question: "Apa dampaknya untuk Telkom secara keseluruhan?",
        answer:
            "1. Faster Client Ramp-Up: AM jadi lebih siap menghadapi klien lebih cepat.\n2. Sales Training at Scale: bisa menjangkau banyak peserta tanpa harus sesi tatap muka.\n3. Promotes Talent Learning Agility: cocok untuk onboarding, rotasi peran, hingga persiapan pemimpin masa depan.\n4. Modular Content: fleksibel dan bisa digunakan di berbagai unit kerja.",
    },
];

export default function FAQSection() {
    return (
        <section className="bg-white py-16 px-4">
            <Container maxWidth="md">
                <h2 className="text-3xl md:text-4xl font-extrabold text-center mb-5">
                    FREQUENTLY ASKED QUESTIONS
                </h2>
                <p className="text-center text-gray-600 mb-10 text-lg">
                    Kumpulan jawaban dari pertanyaan yang sering ditanyakan
                </p>
                <div className="space-y-4">
                    {faqs.map((faq, index) => (
                        <Accordion key={index} className="rounded-lg shadow-sm">
                            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                <Typography fontWeight="bold">{faq.question}</Typography>
                            </AccordionSummary>

                            <AccordionDetails>
                                <Typography className="text-gray-600 whitespace-pre-line">
                                    {faq.answer}
                                </Typography>
                            </AccordionDetails>
                        </Accordion>
                    ))}
                </div>
            </Container>
        </section>
    );
}
