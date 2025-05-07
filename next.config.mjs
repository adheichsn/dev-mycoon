const nextConfig = {
    reactStrictMode: true,
    swcMinify: true,
    // Agar chunk lebih stabil
    experimental: {
        modularizeImports: {},
    },
    output: 'standalone',
    // Untuk menghindari cache chunk lama
    headers: async () => [
        {
            source: '/_next/static/(.*)',
            headers: [
                {
                    key: 'Cache-Control',
                    value: 'public, max-age=0, must-revalidate',
                },
            ],
        },
    ],
};
