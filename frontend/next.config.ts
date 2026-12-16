import type { NextConfig } from "next";

/**
 * Where the Next.js server forwards /api/* (roadmap step 12).
 *
 * The browser only ever talks to this site's own origin: /api/auth/login
 * goes to <backend>/auth/login. Being same-origin lets the API keep the
 * refresh token in an httpOnly, SameSite=Strict cookie, and removes CORS
 * from the browser's path.
 *
 * Read when `next build` (or `next dev`) starts: rewrites are compiled into
 * the build, so rebuild after changing it. A server-side value, never sent
 * to the browser.
 *
 * Set to an empty string (the production image), there is no forwarding here:
 * the reverse proxy sends /api/* straight to the backend (infrastructure/Caddyfile).
 */
const backendUrl = (process.env.API_INTERNAL_URL ?? "http://localhost:4000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // A self-contained server in .next/standalone, for the Docker image.
  output: "standalone",
  poweredByHeader: false,
  // next/image is not used: this also closes the /_next/image endpoint.
  images: { unoptimized: true },
  async rewrites() {
    if (!backendUrl) return [];
    return [{ source: "/api/:path*", destination: `${backendUrl}/:path*` }];
  },
};

export default nextConfig;
