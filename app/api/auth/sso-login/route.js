// /app/api/auth/sso-login/route.js
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";

const trimOrNull = (v) => {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length ? s : null;
};
const mapGender = (v) => {
  const g = String(v || "").toUpperCase();
  if (g === "MALE") return "PRIA";
  if (g === "FEMALE") return "WANITA";
  return "none";
};

function getAesKey() {
  const key = Buffer.from(process.env.SSO_SECRET_KEY || "", "utf8");
  if (key.length !== 32) throw new Error(`SSO_SECRET_KEY must be 32 bytes, got ${key.length}`);
  return key;
}
function encryptAes256CbcZeroIV(plain) {
  const cipher = crypto.createCipheriv("aes-256-cbc", getAesKey(), Buffer.alloc(16, 0));
  return cipher.update(plain, "utf8", "hex") + cipher.final("hex");
}

export async function POST(req) {
  try {
    const body = await req.json();
    const username = trimOrNull(body?.username);
    const password = trimOrNull(body?.password);
    if (!username || !password) {
      return Response.json({ message: "Username dan password wajib diisi" }, { status: 400 });
    }

    // Enkripsi utk SSO eksternal
    let encrypted;
    try { encrypted = encryptAes256CbcZeroIV(password); }
    catch (e) { return Response.json({ message: "Konfigurasi enkripsi SSO tidak valid" }, { status: 500 }); }

    const apiBaseUrl = process.env.SSO_API_BASE_URL;
    const bearer = process.env.EXTERNAL_API_TOKEN;
    if (!apiBaseUrl || !bearer) {
      return Response.json({ message: "Konfigurasi SSO API tidak lengkap" }, { status: 500 });
    }

    // Timeout panggilan SSO
    const controller = new AbortController();
    const TIMEOUT_MS = 12000;
    const killer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let ssoRes, ssoJson;
    try {
      ssoRes = await fetch(`${apiBaseUrl}/v1/external/login-sso`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${bearer}` },
        body: JSON.stringify({ username, password: encrypted }),
        cache: "no-store",
        signal: controller.signal,
      });
      ssoJson = await ssoRes.json().catch(() => ({}));
    } catch (e) {
      clearTimeout(killer);
      if (e?.name === "AbortError") return Response.json({ message: "SSO timeout" }, { status: 504 });
      return Response.json({ message: "SSO network error" }, { status: 502 });
    } finally {
      clearTimeout(killer);
    }

    if (!ssoRes.ok) {
      return Response.json({ message: ssoJson?.message || "SSO Login failed" }, { status: ssoRes.status });
    }

    // Data dari SSO
    const ext = ssoJson?.data || {};
    const email = trimOrNull(ext.email);
    const nik   = trimOrNull(ext.nik);
    const name  = trimOrNull(ext.name) || "";
    const gender = mapGender(ext.gender);

    if (!email && !nik) {
      return Response.json({ message: "SSO tidak mengembalikan email maupun NIK" }, { status: 400 });
    }

    // Sinkronisasi user ke DB (lookup by email OR nik)
    const [rows] = await db.query(
      `SELECT * FROM users WHERE (email = ? AND ? IS NOT NULL) OR (nik = ? AND ? IS NOT NULL) LIMIT 1`,
      [email, email, nik, nik]
    );
    let user;

    if (rows.length) {
      user = rows[0];
      const updates = [], params = [];
      if (user.gender !== gender) { updates.push("gender = ?"); params.push(gender); }
      if (!user.nik && nik)       { updates.push("nik = ?");    params.push(nik); }
      if (!user.email && email)   { updates.push("email = ?");  params.push(email); }
      if (updates.length) {
        params.push(user.id);
        await db.query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, params);
        const [ref] = await db.query(`SELECT * FROM users WHERE id = ?`, [user.id]);
        user = ref[0];
      }
    } else {
      await db.query(
        `INSERT INTO users (name, email, password, role, is_sso, gender, nik)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [name, email, "", "user", 1, gender, nik]
      );
      const [ref] = await db.query(
        `SELECT * FROM users WHERE (email = ? AND ? IS NOT NULL) OR (nik = ? AND ? IS NOT NULL) LIMIT 1`,
        [email, email, nik, nik]
      );
      user = ref[0];
    }

    const clean = JSON.parse(JSON.stringify(user));
    if (!clean?.id) return Response.json({ message: "User ID tidak ditemukan setelah SSO" }, { status: 500 });

    const jwtSecret = process.env.NEXTAUTH_SECRET;
    if (!jwtSecret) return Response.json({ message: "NEXTAUTH_SECRET belum diset" }, { status: 500 });

    const token = jwt.sign(
      { id: clean.id, email: clean.email || null, name: clean.name || null, role: clean.role || "user" },
      jwtSecret,
      { expiresIn: "3d" }
    );

    return Response.json({
      success: true,
      data: {
        id: clean.id, email: clean.email || null, name: clean.name || null,
        role: clean.role || "user", nik: clean.nik || null, gender: clean.gender || "none",
        token
      },
    });
  } catch (err) {
    console.error("SSO login error:", err);
    return Response.json({ message: "Internal Server Error during SSO" }, { status: 500 });
  }
}
