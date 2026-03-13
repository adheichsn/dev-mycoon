/** @type {import('next').NextConfig} */

const nextConfig = {
    reactStrictMode: true,
    output: "standalone",

    headers: async () => [
        {
            source: "/_next/static/:path*",
            headers: [
                { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
            ],
        },
        {
            source: "/games/:path*",
            headers: [
                { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
            ],
        },
    ],
};

export default nextConfig;