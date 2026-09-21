import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    // Team photos (site-content) are uploaded straight to Supabase Storage
    // and stored as full public URLs on that domain - not proxied through
    // the api.* gateway - plus the gateway itself, in case any image ever
    // gets served/proxied from there instead. Without these, next/image
    // (or any future switch to it for these DB-driven images) 400s with
    // "hostname not configured" instead of actually blocking silently.
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/**" },
      { protocol: "https", hostname: "backend-fslms.onrender.com" },
      { protocol: "https", hostname: "api.flextudy.in" },
      { protocol: "http", hostname: "localhost" },
    ],
  },
};

export default nextConfig;
