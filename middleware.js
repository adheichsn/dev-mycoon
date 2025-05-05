import { withAuth } from "next-auth/middleware";

export default withAuth({
    pages: {
        signIn: "/pages/login",
    },
    callbacks: {
        authorized: ({ token, req }) => {
            const { pathname } = req.nextUrl;

            if (!token) return false;

            if (pathname.startsWith("/dashboard") && token.role !== "admin") {
                return false;
            }

            // if (pathname.startsWith("/simulation") && token.role !== "user") {
            //     return false;
            // }

            return true;
        },
    },
});

export const config = {
    matcher: ["/dashboard", "/simulation"],
};
