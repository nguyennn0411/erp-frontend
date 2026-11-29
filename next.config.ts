import type { NextConfig } from "next";

/**
 * The browser only talks to this origin. /api/* is proxied to the Spring Boot API so the session
 * cookie stays first-party (HttpOnly, SameSite=Lax) and no CORS is needed. ERP_API_URL is read at
 * build/start time (e.g. http://api:8080 inside Docker Compose).
 */
const apiUrl = process.env.ERP_API_URL ?? "http://localhost:8080";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
