import jwt from "jsonwebtoken";

const {
  JWT_SECRET,
  EXTERNAL_API_URL,
  EXTERNAL_API_TOKEN,
} = process.env;

export async function POST(req) {
    try {
        const { username, password } = await req.json();

        if (!username || !password) {
            return new Response(
                JSON.stringify({ message: "Username dan password wajib diisi" }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // Panggil login-sso dengan Authorization Bearer token dari env
        const loginRes = await fetch(`${EXTERNAL_API_URL}/v1/external/login-sso`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${EXTERNAL_API_TOKEN}`,
            },
            body: JSON.stringify({ username, password }),
        });

        const loginData = await loginRes.json();

        if (!loginRes.ok || !loginData.success) {
            return new Response(
                JSON.stringify({ message: loginData.message || "Login SSO gagal" }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        // Generate JWT token lokal
        const token = jwt.sign(
            {
                id: loginData.data.id,
                email: loginData.data.email,
                nik: loginData.data.nik,
                name: loginData.data.name,
            },
            JWT_SECRET,
            { expiresIn: "3d" }
        );

        return new Response(
            JSON.stringify({
                message: "Login SSO berhasil",
                token,
                user: {
                    id: loginData.data.id,
                    email: loginData.data.email,
                    nik: loginData.data.nik,
                    name: loginData.data.name,
                },
            }),
            {
                status: 200,
                headers: { "Content-Type": "application/json" },
            }
        );
    } catch (error) {
        console.error("SSO login error:", error);
        return new Response(
            JSON.stringify({ message: "Internal Server Error" }),
            {
                status: 500,
                headers: { "Content-Type": "application/json" },
            }
        );
    }
}
