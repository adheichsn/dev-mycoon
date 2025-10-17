export const runtime = "nodejs";

import crypto from "crypto";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";
import { autoRegisterMyCoon } from "@/lib/mycoon";

const DEBUG = (process.env.SSO_DEBUG || "").toString() === "1";

const trimOrNull = (v) => (v == null ? null : (String(v).trim() || null));
const mapGender = (v) => {
  const g = String(v || "").toUpperCase();
  if (g === "MALE") return "PRIA";
  if (g === "FEMALE") return "WANITA";
  return "none";
};
const toMyCoonGender = (v) => {
  const g = String(v || "").toUpperCase();
  if (["FEMALE", "WANITA"].includes(g)) return "FEMALE";
  return "MALE";
};

function isAxiosTimeoutMsg(msg) {
  return String(msg || "").toLowerCase().includes("timeout of 5000ms exceeded");
}

function encryptHex(plain, keyStr) {
  const key = Buffer.from(String(keyStr || ""), "utf8");
  if (key.length !== 32) throw new Error("SSO_SECRET_KEY harus 32 byte");
  const iv = Buffer.from("0000000000000000", "utf8");
  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
  return cipher.update(plain, "utf8", "hex") + cipher.final("hex");
}

async function callMDLOnce({ apiBaseUrl, bearer, username, passHex }) {
  const controller = new AbortController();
  const killer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`${apiBaseUrl}/v1/external/login-sso`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${bearer}`,
      },
      body: JSON.stringify({ username, password: passHex }),
      cache: "no-store",
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    return { res, json };
  } catch (e) {
    return {
      res: { ok: false, status: e?.name === "AbortError" ? 504 : 502 },
      json: { message: e?.name === "AbortError" ? "SSO timeout" : "SSO network error" },
    };
  } finally {
    clearTimeout(killer);
  }
}

async function callMDLWithRetry(args, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    last = await callMDLOnce(args);
    const msg = last?.json?.message || "";
    const retriable = isAxiosTimeoutMsg(msg) || [502, 503, 504].includes(last?.res?.status);
    if (last.res?.ok || !retriable) return last;
    await new Promise((r) => setTimeout(r, 800 * (i + 1)));
  }
  return last;
}

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));

    const jwtSecret = process.env.NEXTAUTH_SECRET;
    if (!jwtSecret) {
      return Response.json({ message: "NEXTAUTH_SECRET belum diset" }, { status: 500 });
    }

    // === MODE BARU: pakai token MDL ===
    if (body.token) {
      let ext;
      try {
        ext = jwt.decode(body.token) || {};
      } catch {
        return Response.json({ message: "Token MDL tidak valid" }, { status: 400 });
      }

      // cek kedaluwarsa kalau field exp ada
      const now = Math.floor(Date.now() / 1000);
      if (typeof ext?.exp === "number" && now >= ext.exp) {
        return Response.json({ message: "Token MDL sudah kedaluwarsa" }, { status: 401 });
      }

      const email = trimOrNull(ext.email);
      const nik = trimOrNull(ext.nik);
      const name = trimOrNull(ext.name) || "";
      const gender = mapGender(ext.gender);

      // Ambil UID dari body (dua format), fallback ke claim lama
      const mdlUserId =
        (body?.mydigilearn_user_id ?? body?.["mydigilearn-user-id"]) ??
        (ext?.mydigilearn_user_id ?? null);

      if (!email && !nik) {
        return Response.json({ message: "Token MDL tidak berisi email maupun NIK" }, { status: 400 });
      }

      if (DEBUG) {
        console.log("[sso-login] MDL token decoded:", {
          email, nik, name, gender, mdlUserId, hasExp: !!ext?.exp
        });
      }

      // cari user lokal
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
        if (!user.nik && nik) { updates.push("nik = ?"); params.push(nik); }
        if (!user.email && email) { updates.push("email = ?"); params.push(email); }
        // sinkron UID bila berubah/masih kosong
        if (mdlUserId && user.mydigilearn_user_id !== mdlUserId) {
          updates.push("mydigilearn_user_id = ?");
          params.push(mdlUserId);
        }
        if (updates.length) {
          params.push(user.id);
          await db.query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, params);
          const [ref] = await db.query(`SELECT * FROM users WHERE id = ?`, [user.id]);
          user = ref[0];
        }
      } else {
        await db.query(
          `INSERT INTO users (name, email, password, role, is_sso, gender, nik, mydigilearn_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [name, email, "", "user", 1, gender, nik, mdlUserId]
        );
        const [ref] = await db.query(
          `SELECT * FROM users WHERE (email = ? AND ? IS NOT NULL) OR (nik = ? AND ? IS NOT NULL) LIMIT 1`,
          [email, email, nik, nik]
        );
        user = ref[0];
      }

      // auto register ke myCoon (best-effort)
      try {
        if (!user?.id || !name) {
          console.warn("[myCoon] Skip auto-register: id atau name kosong", { id: user?.id, name });
        } else {
          await autoRegisterMyCoon({
            id: user.id,
            nik,
            email,
            name,
            gender: toMyCoonGender(ext.gender || user.gender),
          });
        }
      } catch (e) {
        console.error("[myCoon] auto-register error:", e);
      }

      // buat token internal (ikutkan UID)
      const internalToken = jwt.sign(
        {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          mydigilearn_user_id: user.mydigilearn_user_id || mdlUserId || null,
        },
        jwtSecret,
        { expiresIn: "3d" }
      );

      return Response.json({
        success: true,
        data: { ...user, token: internalToken },
      });
    }

    // === jalur username/email/nik + password (biarkan tetap seperti semula) ===
    const userIn = trimOrNull(body?.username);
    const emailIn = trimOrNull(body?.email);
    const nikIn = trimOrNull(body?.nik);
    const password = body?.password != null ? String(body.password) : null;

    const identifier = userIn || emailIn || nikIn || null;
    if (!identifier || !password) {
      return Response.json({ message: "Wajib isi password dan salah satu: username / email / NIK" }, { status: 400 });
    }

    const apiBaseUrl = process.env.SSO_API_BASE_URL;
    const bearer = process.env.EXTERNAL_API_TOKEN;
    const ssoKey = process.env.SSO_SECRET_KEY;
    if (!apiBaseUrl || !bearer || !ssoKey) {
      return Response.json({ message: "Konfigurasi SSO API tidak lengkap" }, { status: 500 });
    }

    const passHex = encryptHex(password, ssoKey);
    const { res, json } = await callMDLWithRetry({ apiBaseUrl, bearer, username: identifier, passHex });

    if (!res.ok) {
      const msg = json?.message || "";
      const friendly = isAxiosTimeoutMsg(msg)
        ? "Layanan SSO MDL sedang lambat/tidak tersedia. Coba lagi beberapa saat."
        : (msg || "SSO Login failed");
      return Response.json({ message: friendly }, { status: res.status });
    }

    const ext = json?.data || {};
    const email = trimOrNull(ext.email);
    const nik = trimOrNull(ext.nik);
    const name = trimOrNull(ext.name) || "";
    const gender = mapGender(ext.gender);
    const mdlUserId = ext.mydigilearn_user_id || null;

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
      if (!user.nik && nik) { updates.push("nik = ?"); params.push(nik); }
      if (!user.email && email) { updates.push("email = ?"); params.push(email); }
      if (mdlUserId && user.mydigilearn_user_id !== mdlUserId) { updates.push("mydigilearn_user_id = ?"); params.push(mdlUserId); }
      if (updates.length) {
        params.push(user.id);
        await db.query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, params);
        const [ref] = await db.query(`SELECT * FROM users WHERE id = ?`, [user.id]);
        user = ref[0];
      }
    } else {
      await db.query(
        `INSERT INTO users (name, email, password, role, is_sso, gender, nik, mydigilearn_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [name, email, "", "user", 1, gender, nik, mdlUserId]
      );
      const [ref] = await db.query(
        `SELECT * FROM users WHERE (email = ? AND ? IS NOT NULL) OR (nik = ? AND ? IS NOT NULL) LIMIT 1`,
        [email, email, nik, nik]
      );
      user = ref[0];
    }

    try {
      await autoRegisterMyCoon({
        id: user.id,
        nik,
        email,
        name,
        gender: toMyCoonGender(ext.gender || user.gender),
      });
    } catch (e) {
      console.error("[myCoon] auto-register error:", e);
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email || null,
        name: user.name || null,
        role: user.role || "user",
        mydigilearn_user_id: user.mydigilearn_user_id || null,
      },
      jwtSecret,
      { expiresIn: "3d" }
    );

    return Response.json({
      success: true,
      data: {
        id: user.id,
        email: user.email || null,
        name: user.name || null,
        role: user.role || "user",
        nik: user.nik || null,
        gender: user.gender || "none",
        mydigilearn_user_id: user.mydigilearn_user_id || null,
        token,
      },
    });
  } catch (err) {
    console.error("SSO login error:", err);
    return Response.json({ message: "Internal Server Error during SSO" }, { status: 500 });
  }
}
