/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }, { protocol: 'http', hostname: 'localhost' }] },
  // Pages here are per-user (lesson completion, progress, cart). Next 14 reuses a visited dynamic page
  // for 30 s on back/forward navigation, which showed stale completion state; 0 is Next 15's default.
  experimental: { staleTimes: { dynamic: 0 } },
};
export default nextConfig;
