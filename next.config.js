/** @type {import('next').NextConfig} */
module.exports = {
  output: "standalone",
  poweredByHeader: false,
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/images/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  turbopack: {},
  outputFileTracingExcludes: {
    "/**": [
      "./.qa/**",
      "./.npm-cache/**",
      "./.venv/**",
      "./archive/**",
      "./.env*",
      "./data/**",
    ],
  },
  experimental: { serverActions: { bodySizeLimit: "64kb" } },
};
