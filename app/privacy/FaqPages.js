"use client";

import { Container, Typography, Accordion, AccordionSummary, AccordionDetails, Paper } from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

const privacy = {
    title: "Kebijakan Privasi & Ketentuan Penggunaan Simulation-Based Learning",
    description:
        "Platform Simulation-Based Learning (SBL) oleh Telkom Indonesia dirancang untuk mendukung pembelajaran interaktif. Halaman ini menjelaskan bagaimana kami mengelola data dan hak-hak pengguna.",
    content: [
        {
            title: "1. Pengumpulan dan Penggunaan Data",
            description: [
                "Kami mengumpulkan informasi pribadi seperti nama, email, institusi, dan jabatan untuk keperluan registrasi, pelatihan, serta evaluasi pembelajaran.",
                "Data non-pribadi seperti statistik penggunaan, waktu interaksi, dan capaian simulasi dikumpulkan secara otomatis untuk meningkatkan kualitas layanan.",
            ],
        },
        {
            title: "2. Kerahasiaan dan Keamanan",
            description: [
                "Data pribadi Anda tidak akan dibagikan kepada pihak ketiga tanpa persetujuan tertulis, kecuali diwajibkan oleh hukum.",
                "Kami menerapkan standar keamanan terbaik untuk mencegah akses tidak sah dan penyalahgunaan data.",
            ],
        },
        {
            title: "3. Batasan Penggunaan",
            description: [
                "Platform ini hanya boleh digunakan untuk kegiatan edukatif sesuai dengan tujuan Telkom Indonesia.",
                "Penggunaan yang bertentangan dengan hukum atau etika akan menyebabkan pembatasan akses.",
            ],
        },
        {
            title: "4. Hak Kekayaan Intelektual",
            description: [
                "Seluruh konten dan simulasi merupakan milik intelektual Telkom Indonesia.",
                "Penggandaan atau distribusi tanpa izin resmi dilarang.",
            ],
        },
        {
            title: "5. Perubahan Ketentuan",
            description: [
                "Ketentuan ini dapat berubah sewaktu-waktu. Perubahan penting akan diberitahukan melalui platform atau email.",
            ],
        },
        {
            title: "6. Dukungan dan Informasi",
            description: [
                "Untuk pertanyaan lebih lanjut, silakan hubungi tim pendukung kami melalui halaman kontak.",
            ],
        },
    ],
};

export default function FaqPages() {
    return (
        <>
        <div className="pt-22">
        <Container maxWidth="md" sx={{ py: 6 }}>
            <Paper elevation={3} sx={{ p: 4, borderRadius: 4 }}>
                <Typography variant="h4" fontWeight="bold" gutterBottom>
                    {privacy.title}
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
                    {privacy.description}
                </Typography>

                {privacy.content.map((item, idx) => (
                    <Accordion key={idx} disableGutters elevation={0}>
                        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                            <Typography fontWeight="bold">{item.title}</Typography>
                        </AccordionSummary>
                        <AccordionDetails>
                            <ul className="list-disc ml-5">
                                {item.description.map((desc, i) => (
                                    <li key={i}>
                                        <Typography variant="body" color="text.secondary">
                                            {desc}
                                        </Typography>
                                    </li>
                                ))}
                            </ul>
                        </AccordionDetails>
                    </Accordion>
                ))}
            </Paper>
        </Container>
        </div>
        </>
    );
}
