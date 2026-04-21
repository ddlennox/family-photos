/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      // Demo placeholder service used by the starter seed data.
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "fastly.picsum.photos" },
      // Cloudflare R2 public buckets — r2.dev (free) and any custom domain
      // set via R2_PUBLIC_URL. We allow the entire pub-*.r2.dev family so
      // bucket swaps don't need a config change.
      { protocol: "https", hostname: "*.r2.dev" },
      { protocol: "https", hostname: "*.r2.cloudflarestorage.com" },
      // If you add a custom domain (e.g. media.lennox.family) add it here.
    ],
  },
};

export default nextConfig;
