import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@transpose/ds', '@transpose/events', '@transpose/manifest', '@transpose/renderer'],
  compress: false,
  headers() {
    const development = process.env.NODE_ENV === 'development';
    const policy = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ''}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      `connect-src 'self'${development ? ' ws: wss:' : ''}`,
      "frame-ancestors 'self'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; ');
    return Promise.resolve([
      { source: '/preview', headers: [{ key: 'Content-Security-Policy', value: policy }] },
    ]);
  },
  reactStrictMode: true,
  experimental: { optimizePackageImports: ['@transpose/ds'] },
};

export default config;
