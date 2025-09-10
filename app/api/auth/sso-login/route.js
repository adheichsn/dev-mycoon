// /app/api/auth/sso-login/route.js
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";

const DEBUG = (process.env.SSO_DEBUG || "").toString() === "1";

/* ───────── helpers ───────── */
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

/* ───────── decoding utils ───────── */
function decodeCandidates(str) {
  const out = [];
  const raw = (str || "").trim();
  if (!raw) return out;
  try { const b64 = Buffer.from(raw, "base64"); if (b64.length) out.push({ buf: b64, enc: "base64" }); } catch {}
  try { const hex = Buffer.from(raw, "hex");    if (hex.length) out.push({ buf: hex, enc: "hex" }); } catch {}
  const utf = Buffer.from(raw, "utf8"); if (utf.length) out.push({ buf: utf, enc: "utf8" });
  const seen = new Set(); const uniq = [];
  for (const c of out) { const k = `${c.buf.length}:${c.buf.toString("hex").slice(0,16)}`; if (!seen.has(k)) { seen.add(k); uniq.push(c); } }
  return uniq;
}
function getKeyCandidates() {
  const cands = decodeCandidates(process.env.SSO_SECRET_KEY || "")
    .filter(c => c.buf.length === 32 || c.buf.length === 16);
  if (!cands.length) throw new Error(`SSO_SECRET_KEY could not resolve to 16 or 32 bytes (tried base64/hex/utf8)`);
  return cands;
}
function getIVCandidates() {
  const out = [];
  out.push({ buf: Buffer.alloc(16, 0), src: "zero" });
  out.push({ buf: Buffer.from("0000000000000000","utf8"), src: "ascii-0" });
  const raw = process.env.IV_ENCRYPTION || "";
  if (raw.trim()) {
    const ivc = decodeCandidates(raw).filter(c => c.buf.length === 16);
    for (const c of ivc) out.push({ buf: c.buf, src: `env:${c.enc}` });
  }
  const seen = new Set(); const uniq = [];
  for (const c of out) { const k = c.buf.toString("hex"); if (!seen.has(k)) { seen.add(k); uniq.push(c); } }
  return uniq;
}
function encHex(plain, keyBuf, ivBuf) {
  const algo = keyBuf.length === 32 ? "aes-256-cbc" : "aes-128-cbc";
  const cipher = crypto.createCipheriv(algo, keyBuf, ivBuf);
  return cipher.update(plain, "utf8", "hex") + cipher.final("hex");
}

/* ───────── SSO call with multi-attempt ───────── */
async function tryLoginSSO({ apiBaseUrl, bearer, username, password }) {
  const keyCands = getKeyCandidates();    // 16/32 bytes
  const ivCands  = getIVCandidates();     // 16 bytes

  const sortedKeys = [
    ...keyCands.filter(k => k.buf.length === 32), // AES-256 first
    ...keyCands.filter(k => k.buf.length === 16), // then AES-128 (just in case)
  ];

  let last = { res: null, json: null, info: null };

  for (const k of sortedKeys) {
    for (const iv of ivCands) {
      let hex;
      try { hex = encHex(password, k.buf, iv.buf); } catch { continue; }

      try {
        const algo = k.buf.length === 32 ? "AES-256-CBC" : "AES-128-CBC";
        const maskedToken = bearer ? `${bearer.slice(0, 8)}…${bearer.slice(-6)}` : "(none)";
        console.log("[SSO] url        =", `${apiBaseUrl}/v1/external/login-sso`);
        console.log("[SSO] username   =", username);
        console.log("[SSO] key.len    =", k.buf.length, "enc:", k.enc, "algo:", algo);
        console.log("[SSO] iv.src     =", iv.src);
        console.log("[SSO] pwHex.len  =", hex.length);
        if (DEBUG) console.log("[SSO][DEBUG] pwHex =", hex);
        console.log("[SSO] token(mask)=", maskedToken);
      } catch {}

      const controller = new AbortController();
      const TIMEOUT_MS = 12000;
      const killer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      let res, json;
      try {
        res = await fetch(`${apiBaseUrl}/v1/external/login-sso`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${bearer}` },
          body: JSON.stringify({ username, password: hex }),
          cache: "no-store",
          signal: controller.signal,
        });
        json = await res.json().catch(() => ({}));
      } catch (e) {
        json = { message: e?.name === "AbortError" ? "SSO timeout" : "SSO network error" };
        res = { ok: false, status: e?.name === "AbortError" ? 504 : 502 };
      } finally {
        clearTimeout(killer);
      }

      last = { res, json, info: { keyLen: k.buf.length, keyEnc: k.enc, ivSrc: iv.src } };

      if (res.ok) {
        console.log("[SSO] success with", last.info);
        return last;
      }

      const msg = String(json?.message || "").toLowerCase();
      console.warn("[SSO] non-OK:", res.status, "msg:", json?.message, "tried:", last.info);
      if (!msg.includes("invalid encrypted")) return last; // bukan error enkripsi — stop
      // else lanjut coba kombinasi berikutnya
    }
  }

  return last;
}

/* ───────── Handler ───────── */
export async function POST(req) {
  try {
    const body = await req.json();

    const userIn = trimOrNull(body?.username);
    const emailIn = trimOrNull(body?.email);
    const nikIn = trimOrNull(body?.nik);

    // password TIDAK di-trim
    const password = body?.password != null ? String(body.password) : null;

    const identifier = userIn || emailIn || nikIn || null;
    if (!identifier || !password) {
      return Response.json({ message: "Wajib isi password dan salah satu: username / email / NIK" }, { status: 400 });
    }

    const apiBaseUrl = process.env.SSO_API_BASE_URL;
    const bearer = process.env.EXTERNAL_API_TOKEN;
    if (!apiBaseUrl || !bearer) {
      return Response.json({ message: "Konfigurasi SSO API tidak lengkap" }, { status: 500 });
    }

    const attempt = await tryLoginSSO({ apiBaseUrl, bearer, username: identifier, password });
    if (!attempt?.res?.ok) {
      return Response.json({ message: attempt?.json?.message || "SSO Login failed" }, { status: attempt?.res?.status || 400 });
    }

    const ext = attempt.json?.data || {};
    const email = trimOrNull(ext.email);
    const nik   = trimOrNull(ext.nik);
    const name  = trimOrNull(ext.name) || "";
    const gender = mapGender(ext.gender);

    if (!email && !nik) {
      return Response.json({ message: "SSO tidak mengembalikan email maupun NIK" }, { status: 400 });
    }

    const [rows] = await db.query(
      `SELECT * FROM users
       WHERE (email = ? AND ? IS NOT NULL) OR (nik = ? AND ? IS NOT NULL)
       LIMIT 1`,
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
        `SELECT * FROM users
         WHERE (email = ? AND ? IS NOT NULL) OR (nik = ? AND ? IS NOT NULL)
         LIMIT 1`,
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

    console.log("[SSO] login OK -> userId:", clean.id);

    return Response.json({
      success: true,
      data: {
        id: clean.id,
        email: clean.email || null,
        name: clean.name || null,
        role: clean.role || "user",
        nik: clean.nik || null,
        gender: clean.gender || "none",
        token,
      },
    });
  } catch (err) {
    console.error("SSO login error:", err);
    return Response.json({ message: "Internal Server Error during SSO" }, { status: 500 });
  }
}
