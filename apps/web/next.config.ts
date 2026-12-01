import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@transpose/ds', '@transpose/events'],
  compress: false,
  reactStrictMode: true,
  experimental: { optimizePackageImports: ['@transpose/ds'] },
};

export default config;
