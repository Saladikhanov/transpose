import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@transpose/ds', '@transpose/events', '@transpose/manifest', '@transpose/renderer'],
  compress: false,
  reactStrictMode: true,
  experimental: { optimizePackageImports: ['@transpose/ds'] },
};

export default config;
