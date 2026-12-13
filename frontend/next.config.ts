import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  // Lint runs separately (npm run lint) so a style warning never blocks a deploy.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
