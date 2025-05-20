# 🦝 MyCoon - Game-Based Consultative Selling Training

**MyCoon** adalah platform pembelajaran berbasis game (visual novel interaktif) yang dirancang untuk meningkatkan kemampuan **consultative selling** secara menyenangkan, praktis, dan realistis.  
Dikembangkan khusus untuk Account Manager (AM) dan Head of Territory Development (HOTD) di **Telkom Indonesia**.

---

## 🚀 Fitur Unggulan

- 🎮 **Simulasi Game Interaktif**  
  Visual novel berbasis skenario nyata dunia kerja.

- 🧠 **5 Pilar Consultative Selling**
  1. Studi Kasus Bisnis Nyata  
  2. Profiling Pelanggan  
  3. Strategi Dinamis  
  4. Gamifikasi Interaktif  
  5. Pengambilan Keputusan

- 🏅 **Sistem Badge Otomatis**
  - Consultative Master  
  - Strategic Challenger  
  - Engaged Collaborator  
  - Learning Advocate  

- 👩‍🏫 **AI Coach & Feedback**
- ⚙️ **Dashboard Admin**  
  Manajemen user, badge, statistik, dan feedback.

---

## ▶️ Langkah Menjalankan Aplikasi

- Clone Project
- Buat Database (disini menggunakan MySQL)
- Buat File .env di Root Folder

.env example
```bash
DB_HOST=
DB_USER=
DB_PASSWORD=
DB_NAME=

NEXTAUTH_SECRET=
JWT_SECRET=

EMAIL_USER=
EMAIL_PASS=

RESEND_API_KEY=
RESEND_FROM=noreply@smarteye.id

NEXTAUTH_URL=http://localhost:3000
NEXT_PUBLIC_BASE_URL=http://localhost:3000

```

- Install Dependency
    ```bash
    npm install
    ```

- Inisialisasi Database
    ```bash
    npm run init-db
    ```

- Jalankan Aplikasi (Development)
    ```bash
    npm run dev
    ```

- Build untuk Production (Opsional)
    ```bash
    npm run build
    ```

- Scripts yang Tersedia
    ```bash
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "postinstall": "flowbite-react patch",
    "init-db": "node scripts/init-db.js
    ```

---

| Modul           | Deskripsi                                        |
| --------------- | ------------------------------------------------ |
| Halaman Auth    | Login & Register (validasi + enkripsi)           |
| Simulasi Game   | Visual novel interaktif berbasis skenario bisnis |
| User Dashboard  | Profil, badge, info regional & posisi            |
| Admin Panel     | Manajemen user, badge, dan feedback              |
| Sistem Badge    | Pencapaian otomatis berdasarkan performa game    |
| Feedback System | User bisa memberikan feedback untuk evaluasi     |

---

## 🏢 Informasi Kontak

Alamat:
Jl. Gegerkalong Hilir, Kec. Sukasari, Kota Bandung, Jawa Barat, Indonesia

Email: telkomcorpu@telkom.co.id
Telepon: +62 8119 511 001

## 📄 Lisensi

© 2025 smarteye.id x Marshall – All Rights Reserved.
Aplikasi ini dikembangkan khusus untuk kebutuhan internal Telkom Indonesia.


## 🧰 Tech Stack

- **Framework**: Next.js v15.x  
- **Runtime**: Node.js v20.x  
- **Database**: MySQL  
- **Bahasa**: JavaScript  

---

## 📦 Dependencies

```json
"axios", "bcrypt", "bcryptjs", "dotenv", "formidable", "mysql2", "next", "next-auth",
"nodemailer", "react", "react-dom", "react-icons", "styled-jsx", "swiper",
"jsonwebtoken", "jwt-decode", "resend", "react-easy-crop",
"@mui/material", "@mui/icons-material", "@emotion/react", "@emotion/styled",
"@mui/x-data-grid", "flowbite", "flowbite-react"
