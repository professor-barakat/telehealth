import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // DICOM uploads for the migration module exceed the proxy's default 10 MB body buffer
  experimental: { proxyClientMaxBodySize: "200mb" },
  // native SQLite driver must not be bundled
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // T-086: /api/v1 is the stable, versioned path for the mobile app. Routes that exist only for
  // mobile live under src/app/api/v1; every other /api/v1/... call is served by the same handler
  // as /api/... (files are matched before this rewrite runs).
  async rewrites() {
    return { beforeFiles: [], afterFiles: [{ source: "/api/v1/:path*", destination: "/api/:path*" }], fallback: [] };
  },
  async headers() {
    return [
      { source: "/api/v1/:path*", headers: [{ key: "API-Version", value: "1" }] },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
