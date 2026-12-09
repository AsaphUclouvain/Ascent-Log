/** @type {import('next').NextConfig} */

// The browser talks to /api/* on the app's own origin; Next forwards it to the
// FastAPI backend. Same-origin requests keep the session cookie first-party.
const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:8000").replace(/\/$/, "");

const nextConfig = {
  // FastAPI routes end in "/" (e.g. /attempts/). Without this, Next strips the
  // slash, FastAPI answers with a redirect to its own host, and the proxy breaks.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      // Keep the trailing slash FastAPI expects (":path*" alone drops it).
      { source: "/api/:path*/", destination: `${BACKEND_URL}/:path*/` },
      { source: "/api/:path*", destination: `${BACKEND_URL}/:path*` },
    ];
  },
};

export default nextConfig;
