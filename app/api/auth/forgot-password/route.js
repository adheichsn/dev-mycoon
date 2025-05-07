import { db } from "@/lib/db";
import crypto from "crypto";
import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(req) {
    try {
        const { email } = await req.json();
        if (!email) {
            return Response.json({ message: "Email cannot be empty." }, { status: 400 });
        }

        const [rows] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
        if (rows.length === 0) {
            return Response.json({ message: "Email address not registered." }, { status: 404 });
        }

        const user = rows[0];
        const token = crypto.randomBytes(32).toString("hex");
        const expires = new Date(Date.now() + 3600 * 1000); // 1 hour

        await db.query(
            "UPDATE users SET reset_token = ?, reset_token_expiry = ? WHERE id = ?",
            [token, expires, user.id]
        );

        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
        const resetLink = `${baseUrl}/reset-password?token=${token}`;

        const result = await resend.emails.send({
            from: "smarteye.id Support <support@smarteye.id>",
            to: email,
            subject: "Reset Your Simulation Based Learning Account Password",
            html: `
                <p>Hi ${user.name || "there"},</p>
                <p>We received a request to reset the password for your Simulation Based Learning account.</p>
                <p>To create a new password, simply click the button below:</p>
                <p>
                    <a href="${resetLink}" style="display:inline-block;padding:10px 20px;background-color:#D32F2F;color:#fff;text-decoration:none;border-radius:5px;">
                        Reset Password
                    </a>
                </p>
                <p>This link will expire in 1 hour for your security.</p>
                <p>If you didn’t request this, no worries — just ignore this message.</p>
                <br/>
                <p>Thanks,<br/>The Smarteye Team</p>
            `,
        });

        if (result.error) {
            console.error("Email failed:", result.error);
            return Response.json({ message: "Failed to send email." }, { status: 500 });
        }

        return Response.json({ message: "The reset link has been successfully sent to your email." });
    } catch (err) {
        console.error("Unexpected error:", err);
        return Response.json({ message: "A server error occurred." }, { status: 500 });
    }
}
