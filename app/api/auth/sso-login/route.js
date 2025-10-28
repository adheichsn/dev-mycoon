export const runtime = "nodejs";

import crypto from "crypto";
import jwt from "jsonwebtoken";
import {db} from "@/lib/db";
import {autoRegisterMyCoon} from "@/lib/mycoon";

const DEBUG = (process.env.SSO_DEBUG || "").toString() === "1";

const trimOrNull = (v) => (v == null ? null : (String(v).trim() || null));

// === NORMALISASI GENDER (server -> Unity selalu PRIA/WANITA/NONE) ===
const normalizeGender = (v) => {
    const g = String(v ?? "").trim().toUpperCase();
    if (["MALE", "M", "L", "PRIA", "LAKI-LAKI", "LAKI LAKI", "COWO", "COWOK"].includes(g)) return "PRIA";
    if (["FEMALE", "F", "P", "WANITA", "PEREMPUAN", "CEWE", "CEWEK"].includes(g)) return "WANITA";
    return "NONE";
};
// khusus integrasi eksternal yang minta MALE/FEMALE
const toMyCoonGender = (v) => (normalizeGender(v) === "WANITA" ? "FEMALE" : "MALE");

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

async function callMDLOnce({apiBaseUrl, bearer, username, passHex}) {
    const controller = new AbortController();
    const killer = setTimeout(() => controller.abort(), 20000);
    try {
        const res = await fetch(`${apiBaseUrl}/v1/external/login-sso`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${bearer}`,
            },
            body: JSON.stringify({username, password: passHex}),
            cache: "no-store",
            signal: controller.signal,
        });
        const json = await res.json().catch(() => ({}));
        return {res, json};
    } catch (e) {
        return {
            res: {ok: false, status: e?.name === "AbortError" ? 504 : 502},
            json: {message: e?.name === "AbortError" ? "SSO timeout" : "SSO network error"},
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
            return Response.json({message: "NEXTAUTH_SECRET belum diset"}, {status: 500});
        }

        // === MODE BARU: pakai token MDL ===
        if (body.token) {
            let ext;
            try {
                ext = jwt.decode(body.token) || {};
            } catch {
                return Response.json({message: "Token MDL tidak valid"}, {status: 400});
            }

            const email = trimOrNull(ext.email);
            const nik = trimOrNull(ext.nik);
            const name = trimOrNull(ext.name) || "";
            const event_tag = trimOrNull(ext.event_tag);
            const elearning_id = trimOrNull(ext.elearning_id);
            const elearning_type = trimOrNull(ext.elearning_type);
            const gender = normalizeGender(ext.gender);

            // Ambil UID dari body (kebab/snake) lalu fallback ke claim lama
            const rawUid = (
                body?.mydigilearn_user_id ??
                body?.["mydigilearn-user-id"] ??
                ext?.mydigilearn_user_id ??
                ""
            ).toString().trim();

            // whitelist karakter + batasi 64
            const mdlUserId = rawUid && /^[0-9a-zA-Z_-]+$/.test(rawUid) ? rawUid.slice(0, 64) : null;

            if (!email && !nik) {
                return Response.json({message: "Token MDL tidak berisi email maupun NIK"}, {status: 400});
            }

            if (DEBUG) {
                console.log("[sso-login] keys:", Object.keys(body || {}));
                console.log("[sso-login] uid:", mdlUserId);
                console.log("[sso-login] email/nik:", email, nik);
            }

            let user = null;

            // 1) Cari USER berdasarkan UID (prioritas)
            if (mdlUserId) {
                const [byUid] = await db.query(`SELECT *
                                                FROM users
                                                WHERE mydigilearn_user_id = ? LIMIT 1`, [mdlUserId]);
                if (byUid.length) user = byUid[0];
            }

            if (!user) {
                // 2) Fallback: cari by email/nik
                const [rows] = await db.query(
                    `SELECT *
                     FROM users
                     WHERE (email = ? AND ? IS NOT NULL)
                        OR (nik = ? AND ? IS NOT NULL) LIMIT 1`,
                    [email, email, nik, nik]
                );

                if (rows.length) {
                    user = rows[0];

                    // Sinkronisasi ringan + set UID bila kosong
                    const updates = [], params = [];
                    if (normalizeGender(user.gender) !== gender) {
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
                    if (!user.mydigilearn_user_id && mdlUserId) {
                        updates.push("mydigilearn_user_id = ?");
                        params.push(mdlUserId);
                    }

                    if (updates.length) {
                        try {
                            params.push(user.id);
                            await db.query(`UPDATE users
                                            SET ${updates.join(", ")}
                                            WHERE id = ?`, params);
                            const [ref] = await db.query(`SELECT *
                                                          FROM users
                                                          WHERE id = ?`, [user.id]);
                            user = ref[0];
                        } catch (e) {
                            if (e?.code === "ER_DUP_ENTRY" && mdlUserId) {
                                const [owner] = await db.query(
                                    `SELECT *
                                     FROM users
                                     WHERE mydigilearn_user_id = ? LIMIT 1`,
                                    [mdlUserId]
                                );
                                if (owner.length) user = owner[0];
                                else console.warn("[SSO] ER_DUP_ENTRY UID tapi owner tidak ketemu:", mdlUserId);
                            } else {
                                console.warn("[SSO] update warning:", e?.code || e?.message);
                            }
                        }
                    }
                } else {
                    // 3) Insert user baru, prefer ikutkan UID
                    try {
                        await db.query(
                            `INSERT INTO users (name, email, password, role, is_sso, gender, nik, mydigilearn_user_id)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                            [name, email, "", "user", 1, gender, nik, mdlUserId]
                        );
                    } catch (e) {
                        if (e?.code === "ER_DUP_ENTRY") {
                            // email/nik/uid sudah ada — pakai yang existing
                            if (mdlUserId) {
                                const [owner] = await db.query(
                                    `SELECT *
                                     FROM users
                                     WHERE mydigilearn_user_id = ? LIMIT 1`,
                                    [mdlUserId]
                                );
                                if (owner.length) user = owner[0];
                            }
                            if (!user && (email || nik)) {
                                const [byKeys] = await db.query(
                                    `SELECT *
                                     FROM users
                                     WHERE (email = ? AND ? IS NOT NULL)
                                        OR (nik = ? AND ? IS NOT NULL) LIMIT 1`,
                                    [email, email, nik, nik]
                                );
                                if (byKeys.length) user = byKeys[0];
                            }
                        } else {
                            console.error("[SSO] insert user error:", e);
                            return Response.json({message: "Internal error (insert user)"}, {status: 500});
                        }
                    }

                    if (!user) {
                        const [ref] = await db.query(
                            `SELECT *
                             FROM users
                             WHERE (email = ? AND ? IS NOT NULL)
                                OR (nik = ? AND ? IS NOT NULL) LIMIT 1`,
                            [email, email, nik, nik]
                        );
                        user = ref[0];
                    }
                }
            } else {
                // 4) Sudah ketemu by UID — sinkronkan profil (best-effort)
                try {
                    const updates = [], params = [];
                    if (email && user.email !== email) {
                        updates.push("email = ?");
                        params.push(email);
                    }
                    if (nik && !user.nik) {
                        updates.push("nik = ?");
                        params.push(nik);
                    }
                    if (name && user.name !== name) {
                        updates.push("name = ?");
                        params.push(name);
                    }
                    if (normalizeGender(user.gender) !== gender) {
                        updates.push("gender = ?");
                        params.push(gender);
                    }
                    if (updates.length) {
                        params.push(user.id);
                        await db.query(`UPDATE users
                                        SET ${updates.join(", ")}
                                        WHERE id = ?`, params);
                        const [ref] = await db.query(`SELECT *
                                                      FROM users
                                                      WHERE id = ?`, [user.id]);
                        user = ref[0];
                    }
                } catch (e) {
                    console.warn("[SSO] sync profile warning:", e?.code || e?.message);
                }
            }

            // auto register ke myCoon
            try {
                if (!user?.id || !name) {
                    console.warn("[myCoon] Skip auto-register: id atau name kosong", {id: user?.id, name});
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

            const internalToken = jwt.sign(
                {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role,
                    mydigilearn_user_id: user.mydigilearn_user_id || mdlUserId || null,
                    event_tag: event_tag,
                    elearning_id: elearning_id,
                    elearning_type: elearning_type,
                },
                jwtSecret,
                {expiresIn: "3d"}
            );

            return Response.json({
                success: true,
                data: {
                    ...user,
                    gender: normalizeGender(user?.gender),
                    token: internalToken
                },
            });
        }

        // === Jalur username/email/nik + password ===
        const userIn = trimOrNull(body?.username);
        const emailIn = trimOrNull(body?.email);
        const nikIn = trimOrNull(body?.nik);
        const password = body?.password != null ? String(body.password) : null;

        const identifier = userIn || emailIn || nikIn || null;
        if (!identifier || !password) {
            return Response.json({message: "Wajib isi password dan salah satu: username / email / NIK"}, {status: 400});
        }

        const apiBaseUrl = process.env.SSO_API_BASE_URL;
        const bearer = process.env.EXTERNAL_API_TOKEN;
        const ssoKey = process.env.SSO_SECRET_KEY;
        if (!apiBaseUrl || !bearer || !ssoKey) {
            return Response.json({message: "Konfigurasi SSO API tidak lengkap"}, {status: 500});
        }

        const passHex = encryptHex(password, ssoKey);
        const {res, json} = await callMDLWithRetry({apiBaseUrl, bearer, username: identifier, passHex});

        if (!res.ok) {
            const msg = json?.message || "";
            const friendly = isAxiosTimeoutMsg(msg)
                ? "Layanan SSO MDL sedang lambat/tidak tersedia. Coba lagi beberapa saat."
                : (msg || "SSO Login failed");
            return Response.json({message: friendly}, {status: res.status});
        }

        const ext = json?.data || {};
        const email = trimOrNull(ext.email);
        const nik = trimOrNull(ext.nik);
        const name = trimOrNull(ext.name) || "";
        const gender = normalizeGender(ext.gender); // <- PENTING
        const mdlUserId = ext.mydigilearn_user_id || null;

        if (!email && !nik) {
            return Response.json({message: "SSO tidak mengembalikan email maupun NIK"}, {status: 400});
        }

        const [rows] = await db.query(
            `SELECT *
             FROM users
             WHERE (email = ? AND ? IS NOT NULL)
                OR (nik = ? AND ? IS NOT NULL) LIMIT 1`,
            [email, email, nik, nik]
        );

        let user;
        if (rows.length) {
            user = rows[0];
            const updates = [], params = [];
            if (normalizeGender(user.gender) !== gender) {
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
            if (!user.mydigilearn_user_id && mdlUserId) {
                updates.push("mydigilearn_user_id = ?");
                params.push(mdlUserId);
            }
            if (updates.length) {
                params.push(user.id);
                await db.query(`UPDATE users
                                SET ${updates.join(", ")}
                                WHERE id = ?`, params);
                const [ref] = await db.query(`SELECT *
                                              FROM users
                                              WHERE id = ?`, [user.id]);
                user = ref[0];
            }
        } else {
            await db.query(
                `INSERT INTO users (name, email, password, role, is_sso, gender, nik, mydigilearn_user_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [name, email, "", "user", 1, gender, nik, mdlUserId]
            );
            const [ref] = await db.query(
                `SELECT *
                 FROM users
                 WHERE (email = ? AND ? IS NOT NULL)
                    OR (nik = ? AND ? IS NOT NULL) LIMIT 1`,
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
            {expiresIn: "3d"}
        );

        return Response.json({
            success: true,
            data: {
                id: user.id,
                email: user.email || null,
                name: user.name || null,
                role: user.role || "user",
                nik: user.nik || null,
                gender: normalizeGender(user.gender), // <- output pas buat Unity
                mydigilearn_user_id: user.mydigilearn_user_id || null,
                token,
            },
        });
    } catch (err) {
        console.error("SSO login error:", err);
        return Response.json({message: "Internal Server Error during SSO"}, {status: 500});
    }
}

// GET agar bisa dipanggil dengan query params
export async function GET(req) {
    const {searchParams} = new URL(req.url);
    const token = searchParams.get("token");
    const uid = searchParams.get("mydigilearn-user-id") || searchParams.get("mydigilearn_user_id");
    const body = {token, ...(uid ? {"mydigilearn-user-id": uid} : {})};
    return POST(new Request(req.url, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(body),
    }));
}
