export const runtime = "nodejs";

import crypto from "crypto";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";
import { autoRegisterMyCoon } from "@/lib/mycoon";

const DEBUG = (process.env.SSO_DEBUG || "").toString() === "1";

const trimOrNull = (v) => (v == null ? null : (String(v).trim() || null));

function normalizeGender(v) {
    const g = String(v ?? "").trim().toUpperCase();
    if (["MALE", "M", "L", "PRIA", "LAKI-LAKI", "LAKI LAKI", "COWO", "COWOK"].includes(g)) return "PRIA";
    if (["FEMALE", "F", "P", "WANITA", "PEREMPUAN", "CEWE", "CEWEK"].includes(g)) return "WANITA";
    return "NONE";
}

function toMyCoonGender(v) {
    const g = normalizeGender(v);
    if (g === "WANITA") return "FEMALE";
    if (g === "PRIA") return "MALE";
    return null;
}

function isAxiosTimeoutMsg(msg) {
    return String(msg || "").toLowerCase().includes("timeout of 5000ms exceeded");
}

function requireEnv(name) {
    const value = process.env[name];
    if (!value) throw new Error(`Missing env: ${name}`);
    return value;
}

function getCoreConfig() {
    return {
        jwtSecret: requireEnv("NEXTAUTH_SECRET"),
    };
}

function getPasswordSSOConfig() {
    return {
        apiBaseUrl: requireEnv("SSO_API_BASE_URL"),
        bearer: requireEnv("EXTERNAL_API_TOKEN"),
        ssoKey: requireEnv("SSO_SECRET_KEY"),
    };
}

function encryptHex(plain, keyStr) {
    const key = Buffer.from(String(keyStr || ""), "utf8");
    if (key.length !== 32) throw new Error("SSO_SECRET_KEY harus 32 byte");

    const iv = Buffer.from("0000000000000000", "utf8");
    const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
    return cipher.update(plain, "utf8", "hex") + cipher.final("hex");
}

function parseMDLIdentity(ext, body = {}) {
    const rawUid = (
        body?.mydigilearn_user_id ??
        body?.["mydigilearn-user-id"] ??
        ext?.mydigilearn_user_id ??
        ""
    )
        .toString()
        .trim();

    const mdlUserId =
        rawUid && /^[0-9a-zA-Z_-]+$/.test(rawUid) ? rawUid.slice(0, 64) : null;

    return {
        email: trimOrNull(ext?.email),
        nik: trimOrNull(ext?.nik),
        name: trimOrNull(ext?.name) || "",
        gender: normalizeGender(ext?.gender),
        event_tag: trimOrNull(ext?.event_tag),
        elearning_id: trimOrNull(ext?.elearning_id),
        elearning_type: trimOrNull(ext?.elearning_type),
        mdlUserId,
    };
}

function serializeUser(user) {
    return {
        id: user?.id ?? null,
        email: user?.email ?? null,
        name: user?.name ?? null,
        role: user?.role ?? "user",
        nik: user?.nik ?? null,
        gender: normalizeGender(user?.gender),
        mydigilearn_user_id: user?.mydigilearn_user_id ?? null,
    };
}

function signInternalToken(user, jwtSecret, extra = {}) {
    return jwt.sign(
        {
            id: user.id,
            email: user.email || null,
            name: user.name || null,
            role: user.role || "user",
            mydigilearn_user_id: user.mydigilearn_user_id || null,
            ...extra,
        },
        jwtSecret,
        { expiresIn: "3d" }
    );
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
        const retriable =
            isAxiosTimeoutMsg(msg) || [502, 503, 504].includes(last?.res?.status);

        if (last.res?.ok || !retriable) return last;
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
    return last;
}

async function findUserByMDLUserId(mdlUserId) {
    if (!mdlUserId) return null;

    const [rows] = await db.query(
        `SELECT id, name, email, password, role, is_sso, gender, nik, mydigilearn_user_id
     FROM users
     WHERE mydigilearn_user_id = ?
     LIMIT 1`,
        [mdlUserId]
    );

    return rows[0] || null;
}

async function findUserByEmailOrNik(email, nik) {
    if (!email && !nik) return null;

    const [rows] = await db.query(
        `SELECT id, name, email, password, role, is_sso, gender, nik, mydigilearn_user_id
     FROM users
     WHERE (email = ? AND ? IS NOT NULL)
        OR (nik = ? AND ? IS NOT NULL)
     LIMIT 1`,
        [email, email, nik, nik]
    );

    return rows[0] || null;
}

async function findUserById(id) {
    const [rows] = await db.query(
        `SELECT id, name, email, password, role, is_sso, gender, nik, mydigilearn_user_id
     FROM users
     WHERE id = ?
     LIMIT 1`,
        [id]
    );

    return rows[0] || null;
}

async function updateUserFields(userId, patch) {
    const allowedFields = ["name", "email", "gender", "nik", "mydigilearn_user_id"];
    const entries = Object.entries(patch).filter(
        ([key, value]) => allowedFields.includes(key) && value !== undefined
    );

    if (!entries.length) return;

    const sets = entries.map(([key]) => `${key} = ?`).join(", ");
    const values = entries.map(([, value]) => value);

    await db.query(`UPDATE users SET ${sets} WHERE id = ?`, [...values, userId]);
}

async function createSSOUser({ name, email, gender, nik, mdlUserId }) {
    await db.query(
        `INSERT INTO users (name, email, password, role, is_sso, gender, nik, mydigilearn_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [name, email, "", "user", 1, gender, nik, mdlUserId]
    );
}

async function syncUserProfileConservative(user, identity) {
    const patch = {};

    if (!user.email && identity.email) patch.email = identity.email;
    if (!user.nik && identity.nik) patch.nik = identity.nik;
    if (!user.name && identity.name) patch.name = identity.name;
    if (normalizeGender(user.gender) !== identity.gender) patch.gender = identity.gender;
    if (!user.mydigilearn_user_id && identity.mdlUserId) patch.mydigilearn_user_id = identity.mdlUserId;

    if (Object.keys(patch).length) {
        await updateUserFields(user.id, patch);
        return await findUserById(user.id);
    }

    return user;
}

async function syncUserProfilePasswordMode(user, identity) {
    const patch = {};

    if (identity.email && user.email !== identity.email) patch.email = identity.email;
    if (identity.nik && !user.nik) patch.nik = identity.nik;
    if (identity.name && user.name !== identity.name) patch.name = identity.name;
    if (normalizeGender(user.gender) !== identity.gender) patch.gender = identity.gender;
    if (!user.mydigilearn_user_id && identity.mdlUserId) patch.mydigilearn_user_id = identity.mdlUserId;

    if (Object.keys(patch).length) {
        await updateUserFields(user.id, patch);
        return await findUserById(user.id);
    }

    return user;
}

async function findOrProvisionUserTokenMode(identity) {
    let user = null;

    if (identity.mdlUserId) {
        user = await findUserByMDLUserId(identity.mdlUserId);
    }

    if (!user) {
        user = await findUserByEmailOrNik(identity.email, identity.nik);
    }

    if (user) {
        try {
            return await syncUserProfileConservative(user, identity);
        } catch (e) {
            if (e?.code === "ER_DUP_ENTRY" && identity.mdlUserId) {
                const owner = await findUserByMDLUserId(identity.mdlUserId);
                if (owner) return owner;
            }
            throw e;
        }
    }

    try {
        await createSSOUser(identity);
    } catch (e) {
        if (e?.code !== "ER_DUP_ENTRY") throw e;
    }

    if (identity.mdlUserId) {
        user = await findUserByMDLUserId(identity.mdlUserId);
    }
    if (!user) {
        user = await findUserByEmailOrNik(identity.email, identity.nik);
    }

    return user;
}

async function findOrProvisionUserPasswordMode(identity) {
    let user = null;

    if (identity.mdlUserId) {
        user = await findUserByMDLUserId(identity.mdlUserId);
    }

    if (!user) {
        user = await findUserByEmailOrNik(identity.email, identity.nik);
    }

    if (user) {
        try {
            return await syncUserProfilePasswordMode(user, identity);
        } catch (e) {
            if (e?.code === "ER_DUP_ENTRY" && identity.mdlUserId) {
                const owner = await findUserByMDLUserId(identity.mdlUserId);
                if (owner) return owner;
            }
            throw e;
        }
    }

    try {
        await createSSOUser(identity);
    } catch (e) {
        if (e?.code !== "ER_DUP_ENTRY") throw e;
    }

    if (identity.mdlUserId) {
        user = await findUserByMDLUserId(identity.mdlUserId);
    }
    if (!user) {
        user = await findUserByEmailOrNik(identity.email, identity.nik);
    }

    return user;
}

async function safeAutoRegister(user, identity) {
    try {
        if (!user?.id || !identity?.name) {
            if (DEBUG) {
                console.warn("[myCoon] Skip auto-register: id atau name kosong", {
                    id: user?.id,
                    name: identity?.name,
                });
            }
            return;
        }

        await autoRegisterMyCoon({
            id: user.id,
            nik: identity.nik,
            email: identity.email,
            name: identity.name,
            gender: toMyCoonGender(identity.gender || user.gender),
        });
    } catch (e) {
        console.error("[myCoon] auto-register error:", e);
    }
}

async function handleTokenLogin(body, jwtSecret) {
    let ext;
    try {
        ext = jwt.decode(body.token) || {};
    } catch {
        return Response.json({ message: "Token MDL tidak valid" }, { status: 400 });
    }

    const identity = parseMDLIdentity(ext, body);

    if (!identity.email && !identity.nik) {
        return Response.json(
            { message: "Token MDL tidak berisi email maupun NIK" },
            { status: 400 }
        );
    }

    if (DEBUG) {
        console.log("[sso-login] token-mode uid:", identity.mdlUserId);
        console.log("[sso-login] token-mode email/nik:", identity.email, identity.nik);
    }

    let user;
    try {
        user = await findOrProvisionUserTokenMode(identity);
    } catch (e) {
        console.error("[SSO] token-mode provision error:", e);
        return Response.json({ message: "Internal error (provision user)" }, { status: 500 });
    }

    if (!user?.id) {
        return Response.json({ message: "Gagal menemukan atau membuat user" }, { status: 500 });
    }

    await safeAutoRegister(user, identity);

    const internalToken = signInternalToken(user, jwtSecret, {
        event_tag: identity.event_tag,
        elearning_id: identity.elearning_id,
        elearning_type: identity.elearning_type,
    });

    return Response.json({
        success: true,
        data: {
            ...serializeUser(user),
            token: internalToken,
            event_tag: identity.event_tag,
            elearning_id: identity.elearning_id,
            elearning_type: identity.elearning_type,
        },
    });
}

async function handlePasswordLogin(body, jwtSecret) {
    const userIn = trimOrNull(body?.username);
    const emailIn = trimOrNull(body?.email);
    const nikIn = trimOrNull(body?.nik);
    const password = body?.password != null ? String(body.password) : null;

    const identifier = userIn || emailIn || nikIn || null;
    if (!identifier || !password) {
        return Response.json(
            { message: "Wajib isi password dan salah satu: username / email / NIK" },
            { status: 400 }
        );
    }

    let cfg;
    try {
        cfg = getPasswordSSOConfig();
    } catch {
        return Response.json({ message: "Konfigurasi SSO API tidak lengkap" }, { status: 500 });
    }

    const passHex = encryptHex(password, cfg.ssoKey);
    const { res, json } = await callMDLWithRetry({
        apiBaseUrl: cfg.apiBaseUrl,
        bearer: cfg.bearer,
        username: identifier,
        passHex,
    });

    if (!res.ok) {
        const msg = json?.message || "";
        const friendly = isAxiosTimeoutMsg(msg)
            ? "Layanan SSO MDL sedang lambat/tidak tersedia. Coba lagi beberapa saat."
            : (msg || "SSO Login failed");

        return Response.json({ message: friendly }, { status: res.status });
    }

    const ext = json?.data || {};
    const identity = parseMDLIdentity(ext, {});

    if (!identity.email && !identity.nik) {
        return Response.json(
            { message: "SSO tidak mengembalikan email maupun NIK" },
            { status: 400 }
        );
    }

    let user;
    try {
        user = await findOrProvisionUserPasswordMode(identity);
    } catch (e) {
        console.error("[SSO] password-mode provision error:", e);
        return Response.json({ message: "Internal error (provision user)" }, { status: 500 });
    }

    if (!user?.id) {
        return Response.json({ message: "Gagal menemukan atau membuat user" }, { status: 500 });
    }

    await safeAutoRegister(user, identity);

    const token = signInternalToken(user, jwtSecret);

    return Response.json({
        success: true,
        data: {
            ...serializeUser(user),
            token,
        },
    });
}

export async function POST(req) {
    try {
        const body = await req.json().catch(() => ({}));
        const { jwtSecret } = getCoreConfig();

        if (body?.token) {
            return await handleTokenLogin(body, jwtSecret);
        }

        return await handlePasswordLogin(body, jwtSecret);
    } catch (err) {
        console.error("SSO login error:", err);
        return Response.json(
            { message: "Internal Server Error during SSO" },
            { status: 500 }
        );
    }
}

export async function GET() {
    return Response.json(
        { message: "Method not allowed" },
        { status: 405 }
    );
}