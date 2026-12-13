import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https://tiles.openfreemap.org https://s3.amazonaws.com https://tiles.maps.eox.at data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://tiles.openfreemap.org https://s3.amazonaws.com https://tiles.maps.eox.at",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // cacheComponents/partialPrefetching dimatikan: pada Next 16.5 keduanya
  // membuat segmen Suspense ter-stream tetapi swap $RC tidak pernah jalan,
  // sehingga halaman dinamis berhenti di skeleton (hydration tidak selesai).
  cacheComponents: false,
  partialPrefetching: false,
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: cspDirectives },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
