import { withAuth } from "next-auth/middleware";

export default withAuth({
    pages: {
        signIn: "/pages/login",
    },
    callbacks: {
        authorized: ({ token, req }) => {
            const { pathname } = req.nextUrl;

            // Cek login dulu
            if (!token) return false;

            // Hanya allow akses ke /dashboard jika role = 'admin'
            if (pathname.startsWith("/dashboard") && token.role !== "admin") {
                return false;
            }

            return true;
        },
    },
});

export const config = {
    matcher: ["/dashboard"],
};
