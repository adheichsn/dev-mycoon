import crypto from "crypto";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";

export const runtime = "nodejs";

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

/* ───────── AES util ───────── */
function encryptPassword(plain) {
  const keyStr = process.env.SSO_SECRET_KEY || "";
  const key = Buffer.from(String(keyStr), "utf8");
  if (key.length !== 32) {
    throw new Error(
      `SSO_SECRET_KEY harus 32 byte, sekarang ${key.length} byte`
    );
  }

  // ⚠️ IV = "0000000000000000" (16 karakter ASCII '0')
  const iv = Buffer.from("0000000000000000", "utf8");

  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
  return cipher.update(plain, "utf8", "hex") + cipher.final("hex");
}

/* ───────── SSO call ───────── */
async function tryLoginSSO({ apiBaseUrl, bearer, username, password }) {
  let hex;
  try {
    hex = encryptPassword(password);
  } catch (err) {
    return {
      res: { ok: false, status: 500 },
      json: { message: err.message },
    };
  }

  if (DEBUG) {
    console.log("[SSO][DEBUG] probe =", password, "=>", hex);
  }

  const controller = new AbortController();
  const TIMEOUT_MS = 12000;
  const killer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res, json;
  try {
    res = await fetch(`${apiBaseUrl}/v1/external/login-sso`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${bearer}`,
      },
      body: JSON.stringify({ username, password: hex }),
      cache: "no-store",
      signal: controller.signal,
    });
    json = await res.json().catch(() => ({}));
  } catch (e) {
    json = {
      message: e?.name === "AbortError" ? "SSO timeout" : "SSO network error",
    };
    res = { ok: false, status: e?.name === "AbortError" ? 504 : 502 };
  } finally {
    clearTimeout(killer);
  }

  return { res, json };
}

/* ───────── Handler ───────── */
export async function POST(req) {
  try {
    const body = await req.json();

    const userIn = trimOrNull(body?.username);
    const emailIn = trimOrNull(body?.email);
    const nikIn = trimOrNull(body?.nik);

    const password = body?.password != null ? String(body.password) : null;
    const identifier = userIn || emailIn || nikIn || null;

    if (!identifier || !password) {
      return Response.json(
        {
          message:
            "Wajib isi password dan salah satu: username / email / NIK",
        },
        { status: 400 }
      );
    }

    const apiBaseUrl = process.env.SSO_API_BASE_URL;
    const bearer = process.env.EXTERNAL_API_TOKEN;
    if (!apiBaseUrl || !bearer) {
      return Response.json(
        { message: "Konfigurasi SSO API tidak lengkap" },
        { status: 500 }
      );
    }

    const attempt = await tryLoginSSO({
      apiBaseUrl,
      bearer,
      username: identifier,
      password,
    });
    if (!attempt?.res?.ok) {
      return Response.json(
        { message: attempt?.json?.message || "SSO Login failed" },
        { status: attempt?.res?.status || 400 }
      );
    }

    const ext = attempt.json?.data || {};
    const email = trimOrNull(ext.email);
    const nik = trimOrNull(ext.nik);
    const name = trimOrNull(ext.name) || "";
    const gender = mapGender(ext.gender);

    if (!email && !nik) {
      return Response.json(
        { message: "SSO tidak mengembalikan email maupun NIK" },
        { status: 400 }
      );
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
      const updates = [],
        params = [];
      if (user.gender !== gender) {
        updates.push("gender = ?");
        params.push(gender);
      }
      if (!user.nik && nik) {
        updates.push("nik = ?");
        params.push(nik);
      }
      if (!user.email && email) {
        updates.push("email = ?");
        params.push(email);
      }
      if (updates.length) {
        params.push(user.id);
        await db.query(
          `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
          params
        );
        const [ref] = await db.query(
          `SELECT * FROM users WHERE id = ?`,
          [user.id]
        );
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
    if (!clean?.id) {
      return Response.json(
        { message: "User ID tidak ditemukan setelah SSO" },
        { status: 500 }
      );
    }

    const jwtSecret = process.env.NEXTAUTH_SECRET;
    if (!jwtSecret) {
      return Response.json(
        { message: "NEXTAUTH_SECRET belum diset" },
        { status: 500 }
      );
    }

    const token = jwt.sign(
      {
        id: clean.id,
        email: clean.email || null,
        name: clean.name || null,
        role: clean.role || "user",
      },
      jwtSecret,
      { expiresIn: "3d" }
    );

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
    return Response.json(
      { message: "Internal Server Error during SSO" },
      { status: 500 }
    );
  }
}
