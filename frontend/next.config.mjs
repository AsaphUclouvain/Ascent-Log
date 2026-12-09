/** @type {import('next').NextConfig} */

// The browser talks to /api/* on the app's own origin; Next forwards it to the
// FastAPI backend. Same-origin requests keep the session cookie first-party.
const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:8000").replace(/\/$/, "");

const nextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
};

export default nextConfig;
